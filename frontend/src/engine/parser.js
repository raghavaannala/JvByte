// parser.js — Clean Java-subset parser + bytecode emitter
import { Lexer } from './lexer.js';
import { Token, TYPE_TOKENS, MODIFIER_TOKENS } from './token.js';

/* ─── Tiny bytecode emitter ────────────────────────────────────────── */
class Emitter {
    constructor() {
        this.instructions = []; // { addr, text, isComment }
        this.addr = 0;
        this.scopes = [{}];     // variable name → local-variable slot
        this.nextSlot = 0;
    }

    /* scope */
    pushScope() { this.scopes.push({}); }
    popScope() { this.scopes.pop(); }
    resetScope() { this.scopes = [{}]; this.nextSlot = 0; }

    declare(name) {
        const slot = this.nextSlot++;
        this.scopes[this.scopes.length - 1][name] = slot;
        return slot;
    }
    lookup(name) {
        for (let i = this.scopes.length - 1; i >= 0; i--)
            if (Object.prototype.hasOwnProperty.call(this.scopes[i], name))
                return this.scopes[i][name];
        return null; // unknown variable
    }

    /* raw emit */
    emit(text) {
        const idx = this.instructions.length;
        this.instructions.push({ addr: this.addr, text, isComment: false });
        return idx;                      // index for back-patching
    }
    comment(text) {
        this.instructions.push({ addr: null, text: `; ${text}`, isComment: true });
    }
    patch(idx, placeholder, value) {   // replace placeholder in instruction text
        this.instructions[idx].text =
            this.instructions[idx].text.replace(placeholder, String(value));
    }

    /* typed emit helpers */
    istore(slot) {
        const t = slot < 4 ? `istore_${slot}` : `istore ${slot}`;
        const sz = slot < 4 ? 1 : 2;
        const idx = this.emit(`${this.addr}: ${t}`); this.addr += sz; return idx;
    }
    iload(slot) {
        const t = slot < 4 ? `iload_${slot}` : `iload ${slot}`;
        const sz = slot < 4 ? 1 : 2;
        const idx = this.emit(`${this.addr}: ${t}`); this.addr += sz; return idx;
    }
    ipush(n) {
        let t, sz;
        if (n >= 0 && n <= 5) { t = `iconst_${n}`; sz = 1; }
        else if (n >= -128 && n <= 127) { t = `bipush ${n}`; sz = 2; }
        else { t = `sipush ${n}`; sz = 3; }
        const idx = this.emit(`${this.addr}: ${t}`); this.addr += sz; return idx;
    }
    iadd() { const i = this.emit(`${this.addr}: iadd`); this.addr++; return i; }
    isub() { const i = this.emit(`${this.addr}: isub`); this.addr++; return i; }
    imul() { const i = this.emit(`${this.addr}: imul`); this.addr++; return i; }
    idiv() { const i = this.emit(`${this.addr}: idiv`); this.addr++; return i; }
    irem() { const i = this.emit(`${this.addr}: irem`); this.addr++; return i; }
    ineg() { const i = this.emit(`${this.addr}: ineg`); this.addr++; return i; }
    iop(op) {
        return op === '+' ? this.iadd() : op === '-' ? this.isub()
            : op === '*' ? this.imul() : op === '/' ? this.idiv() : this.irem();
    }

    // Comparison: emits if_icmpXX with placeholder for jump target
    // op: Token value for the comparison operator
    icmp(op) {
        const map = {
            [Token.LESSER_OP]: 'if_icmpge',
            [Token.GREATER_OP]: 'if_icmple',
            [Token.EQ_OP]: 'if_icmpne',
            [Token.NOT_EQ]: 'if_icmpeq',
            [Token.GEQ_OP]: 'if_icmpgt',
            [Token.LEQ_OP]: 'if_icmplt',
        };
        const mnem = map[op] || 'if_icmpne';
        const idx = this.emit(`${this.addr}: ${mnem} ??`);
        this.addr += 3;
        return idx;
    }

    goto(dest) {
        if (dest !== undefined) {
            const idx = this.emit(`${this.addr}: goto ${dest}`);
            this.addr += 3; return idx;
        }
        const idx = this.emit(`${this.addr}: goto ??`);
        this.addr += 3; return idx;
    }

    ldc(val) {
        const idx = this.emit(`${this.addr}: ldc ${val}`); this.addr += 2; return idx;
    }
    getstatic(ref) {
        const idx = this.emit(`${this.addr}: getstatic ${ref}`); this.addr += 3; return idx;
    }
    invokevirtual(sig) {
        const idx = this.emit(`${this.addr}: invokevirtual ${sig}`); this.addr += 3; return idx;
    }
    ireturn() { const i = this.emit(`${this.addr}: ireturn`); this.addr++; return i; }
    vreturn() { const i = this.emit(`${this.addr}: return`); this.addr++; return i; }

    // Build final output array of strings
    output() {
        return this.instructions.map(i => i.text);
    }
}

/* ─── Parser ────────────────────────────────────────────────────────── */
export function compile(source) {
    const lexer = new Lexer(source);
    const em = new Emitter();
    const steps = [];

    function step(rule, description, code) {
        steps.push({ rule, description, bytecode: code || null });
    }

    let tok = Token.EOF;
    let ident = '';

    function advance() {
        tok = lexer.lex();
        ident = lexer.ident;
        return tok;
    }

    function is(t) { return tok === t; }
    function isType() { return TYPE_TOKENS.has(tok); }
    function isMod() { return MODIFIER_TOKENS.has(tok); }

    function expect(t) {
        if (tok !== t) throw new Error(
            `Expected token ${t} but got ${tok} ('${ident || lexer.nextChar}')`);
        advance();
    }

    function expectIdent(expected) {
        if (tok !== Token.ID || ident !== expected)
            throw new Error(`Expected '${expected}' but got '${ident}'`);
        advance();
    }

    // Prime first token
    advance();

    /* ── program ──────────────────────────────────────────────────────── */
    function parseProgram() {
        if (is(Token.KEY_CLASS)) {
            parseClassDecl();
        } else if (is(Token.KEY_INT) || is(Token.KEY_DOUBLE) || is(Token.KEY_BOOLEAN)) {
            // TinyPL fallback
            step('Program', 'TinyPL mode: int idlist ; stmts end');
            parseTinyPLDecl();
            while (!is(Token.KEY_END) && !is(Token.EOF)) parseStmt();
        } else {
            // Bare statements — wrap in implicit main
            step('Program', 'Implicit main()');
            em.comment('class Main');
            em.comment('method: public static void main(String[] args)');
            while (!is(Token.EOF)) parseStmt();
            em.vreturn();
        }
    }

    /* ── TinyPL int idlist ; ─────────────────────────────────────────── */
    function parseTinyPLDecl() {
        advance(); // skip 'int'
        do {
            if (is(Token.COMMA)) advance();
            const name = ident;
            em.declare(name);
            step('Decls', `declare ${name}`);
            advance();
        } while (is(Token.COMMA));
        expect(Token.SEMICOLON);
    }

    /* ── class ───────────────────────────────────────────────────────── */
    function parseClassDecl() {
        expect(Token.KEY_CLASS);
        const className = ident;
        step('Class', `class ${className}`);
        em.comment(`class ${className}`);
        advance(); // class name

        // skip extends/implements
        while (!is(Token.LEFT_BRACE) && !is(Token.EOF)) advance();
        expect(Token.LEFT_BRACE);
        parseClassBody();
        if (is(Token.RIGHT_BRACE)) advance();
    }

    function parseClassBody() {
        while (!is(Token.RIGHT_BRACE) && !is(Token.EOF)) {
            if (isMod() || isType() || is(Token.KEY_VOID)) {
                parseClassMember();
            } else {
                advance();
            }
        }
    }

    function parseClassMember() {
        const mods = [];
        while (isMod()) { mods.push(ident); advance(); }

        const retIdent = ident;
        const retTok = tok;
        advance(); // consume return type

        // array return type []
        if (is(Token.LEFT_BRACKET)) { advance(); if (is(Token.RIGHT_BRACKET)) advance(); }

        if (!is(Token.ID)) {
            // skip to ;
            while (!is(Token.SEMICOLON) && !is(Token.EOF)) advance();
            if (is(Token.SEMICOLON)) advance();
            return;
        }
        const memberName = ident;
        advance();

        if (is(Token.LEFT_PAREN)) {
            parseMethodDecl(mods, retIdent, retTok, memberName);
        } else {
            // field — skip to ;
            while (!is(Token.SEMICOLON) && !is(Token.EOF)) advance();
            if (is(Token.SEMICOLON)) advance();
        }
    }

    function parseMethodDecl(mods, retType, retTok, name) {
        step('Method', `${mods.join(' ')} ${retType} ${name}(...)`);
        em.comment(`method: ${mods.join(' ')} ${retType} ${name}(...)`);
        em.resetScope();

        expect(Token.LEFT_PAREN);
        parseParams();
        expect(Token.RIGHT_PAREN);

        // throws clause
        if (is(Token.ID) && ident === 'throws') {
            advance();
            while (is(Token.ID) || is(Token.COMMA)) advance();
        }
        if (is(Token.SEMICOLON)) { advance(); return; }

        expect(Token.LEFT_BRACE);
        em.pushScope();
        while (!is(Token.RIGHT_BRACE) && !is(Token.EOF)) parseStmt();
        em.popScope();
        expect(Token.RIGHT_BRACE);

        if (retTok === Token.KEY_VOID) em.vreturn();
        em.comment(`end ${name}`);
    }

    function parseParams() {
        while (!is(Token.RIGHT_PAREN) && !is(Token.EOF)) {
            if (isType()) {
                advance(); // type
                if (is(Token.LEFT_BRACKET)) { advance(); if (is(Token.RIGHT_BRACKET)) advance(); }
                if (is(Token.ID)) { em.declare(ident); advance(); }
            } else if (is(Token.COMMA)) {
                advance();
            } else {
                advance();
            }
        }
    }

    /* ── statement ───────────────────────────────────────────────────── */
    function parseStmt() {
        if (isType()) { parseLocalDecl(); return; }

        switch (tok) {
            case Token.KEY_IF: parseIf(); break;
            case Token.KEY_WHILE: parseWhile(); break;
            case Token.KEY_FOR: parseFor(); break;
            case Token.KEY_RETURN: parseReturn(); break;
            case Token.LEFT_BRACE: parseBlock(); break;
            case Token.SEMICOLON: advance(); break;   // empty stmt

            case Token.ID: {
                const name = ident;
                advance(); // consume id
                if (is(Token.ASSIGN_OP)) {
                    step('Assign', `${name} = expr`);
                    advance();
                    parseExpr();
                    const slot = em.lookup(name);
                    if (slot !== null) {
                        const idx = em.istore(slot);
                        step('Assign', `istore ${name}`, em.instructions[idx].text);
                    }
                    expect(Token.SEMICOLON);
                } else if (is(Token.INC_OP) || is(Token.DEC_OP)) {
                    const inc = is(Token.INC_OP);
                    step('IncDec', `${name}${inc ? '++' : '--'}`);
                    const slot = em.lookup(name);
                    if (slot !== null) {
                        em.iload(slot); em.ipush(1); inc ? em.iadd() : em.isub(); em.istore(slot);
                    }
                    advance();
                    expect(Token.SEMICOLON);
                } else if (is(Token.DOT)) {
                    parseCallChain(name, true);
                    expect(Token.SEMICOLON);
                } else {
                    // skip unknown
                    while (!is(Token.SEMICOLON) && !is(Token.RIGHT_BRACE) && !is(Token.EOF)) advance();
                    if (is(Token.SEMICOLON)) advance();
                }
                break;
            }

            default:
                advance(); // skip unknown token
                break;
        }
    }

    /* ── local variable declaration ──────────────────────────────────── */
    function parseLocalDecl() {
        advance(); // type
        if (is(Token.LEFT_BRACKET)) { advance(); if (is(Token.RIGHT_BRACKET)) advance(); }
        if (!is(Token.ID)) {
            while (!is(Token.SEMICOLON) && !is(Token.EOF)) advance();
            if (is(Token.SEMICOLON)) advance();
            return;
        }
        do {
            if (is(Token.COMMA)) advance();
            const name = ident;
            const slot = em.declare(name);
            step('LocalDecl', `${name} → slot ${slot}`);
            advance();
            if (is(Token.ASSIGN_OP)) {
                advance();
                if (is(Token.KEY_NEW)) {
                    while (!is(Token.SEMICOLON) && !is(Token.COMMA) && !is(Token.EOF)) advance();
                } else {
                    parseExpr();
                    const idx = em.istore(slot);
                    step('LocalDecl', `istore_${slot}`, em.instructions[idx].text);
                }
            }
        } while (is(Token.COMMA));
        expect(Token.SEMICOLON);
    }

    /* ── method call chain: a.b.c(args) ─────────────────────────────── */
    // asStmt: true when called as a statement (result discarded), false in expr
    function parseCallChain(firstName, asStmt) {
        const chain = [firstName];
        while (is(Token.DOT)) {
            advance(); // skip '.'
            if (is(Token.ID)) { chain.push(ident); advance(); }
        }

        const method = chain[chain.length - 1];
        const obj = chain.slice(0, -1).join('.');

        if (obj === 'System.out' && (method === 'println' || method === 'print')) {
            step('Println', `System.out.${method}(...)`);
            const gsIdx = em.getstatic('java/lang/System/out Ljava/io/PrintStream;');
            step('Println', 'getstatic', em.instructions[gsIdx].text);
            expect(Token.LEFT_PAREN);
            if (!is(Token.RIGHT_PAREN)) {
                if (is(Token.STR_LIT)) {
                    const v = lexer.strValue;
                    const idx = em.ldc(`"${v}"`);
                    step('Println', `ldc "${v}"`, em.instructions[idx].text);
                    advance();
                    const sig = `java/io/PrintStream/${method}(Ljava/lang/String;)V`;
                    const iv = em.invokevirtual(sig);
                    step('Println', 'invokevirtual println(String)', em.instructions[iv].text);
                } else {
                    parseExpr();
                    const sig = `java/io/PrintStream/${method}(I)V`;
                    const iv = em.invokevirtual(sig);
                    step('Println', `invokevirtual ${method}(int)`, em.instructions[iv].text);
                }
            } else {
                const sig = `java/io/PrintStream/${method}()V`;
                const iv = em.invokevirtual(sig);
                step('Println', `invokevirtual ${method}()`, em.instructions[iv].text);
            }
            expect(Token.RIGHT_PAREN);
        } else {
            // Generic call — skip args
            step('Call', `${chain.join('.')}(...)`);
            if (is(Token.LEFT_PAREN)) {
                advance();
                let depth = 1;
                while (depth > 0 && !is(Token.EOF)) {
                    if (is(Token.LEFT_PAREN)) depth++;
                    else if (is(Token.RIGHT_PAREN)) depth--;
                    if (depth > 0) advance();
                }
                if (is(Token.RIGHT_PAREN)) advance();
            }
            // Push placeholder 0 if used in expression context
            if (!asStmt) em.ipush(0);
        }
    }

    /* ── block ───────────────────────────────────────────────────────── */
    function parseBlock() {
        expect(Token.LEFT_BRACE);
        em.pushScope();
        while (!is(Token.RIGHT_BRACE) && !is(Token.EOF)) parseStmt();
        em.popScope();
        expect(Token.RIGHT_BRACE);
    }

    /* ── if/else ─────────────────────────────────────────────────────── */
    function parseIf() {
        step('If', 'if ( cond ) stmt [else stmt]');
        expect(Token.KEY_IF);
        expect(Token.LEFT_PAREN);
        const cmpIdx = parseRelExp();
        expect(Token.RIGHT_PAREN);
        parseStmt();

        if (is(Token.KEY_ELSE)) {
            const gotoIdx = em.goto();           // goto past else
            em.patch(cmpIdx, '??', em.addr);     // false → start of else
            step('If', `false branch → ${em.addr}`);
            advance(); // skip else
            parseStmt();
            em.patch(gotoIdx, '??', em.addr);    // end of else
            step('If', `end else → ${em.addr}`);
        } else {
            em.patch(cmpIdx, '??', em.addr);
            step('If', `end if → ${em.addr}`);
        }
    }

    /* ── while ───────────────────────────────────────────────────────── */
    function parseWhile() {
        step('While', 'while ( cond ) stmt');
        expect(Token.KEY_WHILE);
        const loopTop = em.addr;
        expect(Token.LEFT_PAREN);
        const cmpIdx = parseRelExp();
        expect(Token.RIGHT_PAREN);
        parseStmt();
        const backIdx = em.goto(loopTop);
        em.patch(cmpIdx, '??', em.addr);
        step('While', `exit → ${em.addr}`);
    }

    /* ── for ─────────────────────────────────────────────────────────── */
    function parseFor() {
        step('For', 'for ( init ; cond ; update ) body');
        expect(Token.KEY_FOR);
        expect(Token.LEFT_PAREN);
        em.pushScope();

        // Init
        if (!is(Token.SEMICOLON)) {
            if (isType()) parseLocalDecl();
            else parseStmt();     // parses + consumes ;
        } else advance();                // skip ';'

        // Condition
        const condAddr = em.addr;
        let cmpIdx = -1;
        if (!is(Token.SEMICOLON)) {
            cmpIdx = parseRelExp();
        }
        expect(Token.SEMICOLON);

        // Collect update tokens without executing them yet
        const updateTokens = [];
        let depth = 0;
        while (!is(Token.RIGHT_PAREN) && !is(Token.EOF)) {
            updateTokens.push({ tok, ident: lexer.ident, intValue: lexer.intValue, nextChar: lexer.nextChar });
            advance();
        }
        expect(Token.RIGHT_PAREN);

        // Body
        parseStmt();

        // Replay update tokens
        replayTokens(updateTokens);

        // Jump back to condition
        em.goto(condAddr);
        step('For', `goto condition → ${condAddr}`);

        if (cmpIdx >= 0) {
            em.patch(cmpIdx, '??', em.addr);
            step('For', `exit → ${em.addr}`);
        }
        em.popScope();
    }

    // Replay a saved token list as assignments/increments
    function replayTokens(tokens) {
        let i = 0;
        function peek() { return i < tokens.length ? tokens[i] : { tok: Token.EOF }; }
        function consume() { return i < tokens.length ? tokens[i++] : { tok: Token.EOF }; }

        while (i < tokens.length) {
            const t = consume();
            if (t.tok === Token.ID) {
                const name = t.ident;
                const next = peek();
                if (next.tok === Token.ASSIGN_OP) {
                    consume(); // skip =
                    // parse a simple expr from remaining tokens
                    const slot = em.lookup(name);
                    // For simplicity, emit the next token's value
                    const val = peek();
                    if (val.tok === Token.INT_LIT) {
                        em.ipush(val.intValue); consume();
                        if (slot !== null) em.istore(slot);
                    }
                } else if (next.tok === Token.INC_OP || next.tok === Token.DEC_OP) {
                    consume();
                    const slot = em.lookup(name);
                    if (slot !== null) {
                        em.iload(slot); em.ipush(1);
                        next.tok === Token.INC_OP ? em.iadd() : em.isub();
                        em.istore(slot);
                    }
                }
            } else if (t.tok === Token.COMMA) {
                // multiple update expressions - just continue
            }
        }
    }

    /* ── return ──────────────────────────────────────────────────────── */
    function parseReturn() {
        step('Return', 'return [expr]');
        expect(Token.KEY_RETURN);
        if (!is(Token.SEMICOLON)) {
            parseExpr();
            const idx = em.ireturn();
            step('Return', 'ireturn', em.instructions[idx].text);
        } else {
            const idx = em.vreturn();
            step('Return', 'return', em.instructions[idx].text);
        }
        expect(Token.SEMICOLON);
    }

    /* ── relational expression — returns index of the cmp instruction ── */
    function parseRelExp() {
        step('RelExp', 'expr relop expr');
        parseExpr();
        const relOps = new Set([
            Token.LESSER_OP, Token.GREATER_OP, Token.EQ_OP, Token.NOT_EQ,
            Token.GEQ_OP, Token.LEQ_OP,
        ]);
        if (!relOps.has(tok)) {
            // boolean value already on stack — emit a truthy compare (≠ 0)
            em.ipush(0);
            const idx = em.icmp(Token.EQ_OP);
            return idx;
        }
        const op = tok;
        advance();
        parseExpr();
        const idx = em.icmp(op);
        step('RelExp', `emit cmp`, em.instructions[idx].text);
        return idx;
    }

    /* ── expr / term / factor ────────────────────────────────────────── */
    function parseExpr() {
        step('Expr', 'term [(+|-) term]*');
        parseTerm();
        while (is(Token.ADD_OP) || is(Token.SUB_OP)) {
            const op = lexer.nextChar;
            advance();
            parseTerm();
            const idx = em.iop(op);
            step('Expr', `emit ${op}`, em.instructions[idx].text);
        }
    }

    function parseTerm() {
        step('Term', 'factor [(*|/|%) factor]*');
        parseFactor();
        while (is(Token.MULT_OP) || is(Token.DIV_OP) || is(Token.MOD_OP)) {
            const op = lexer.nextChar;
            advance();
            parseFactor();
            const idx = em.iop(op);
            step('Term', `emit ${op}`, em.instructions[idx].text);
        }
    }

    function parseFactor() {
        switch (tok) {
            case Token.INT_LIT: {
                const v = lexer.intValue;
                const idx = em.ipush(v);
                step('Factor', `${v}`, em.instructions[idx].text);
                advance();
                break;
            }
            case Token.KEY_TRUE: { em.ipush(1); advance(); step('Factor', 'true'); break; }
            case Token.KEY_FALSE: { em.ipush(0); advance(); step('Factor', 'false'); break; }
            case Token.STR_LIT: {
                const v = lexer.strValue;
                const idx = em.ldc(`"${v}"`);
                step('Factor', `"${v}"`, em.instructions[idx].text);
                advance();
                break;
            }
            case Token.SUB_OP: {
                advance(); parseFactor(); em.ineg();
                step('Factor', 'unary -');
                break;
            }
            case Token.LEFT_PAREN: {
                advance(); parseExpr(); expect(Token.RIGHT_PAREN);
                break;
            }
            case Token.ID: {
                const name = ident;
                advance();
                if (is(Token.DOT)) {
                    parseCallChain(name, false); // expr context
                } else if (is(Token.LEFT_BRACKET)) {
                    advance(); parseExpr(); expect(Token.RIGHT_BRACKET);
                    // array access not fully supported; push 0 placeholder
                    em.ipush(0);
                } else {
                    const slot = em.lookup(name);
                    if (slot !== null) {
                        const idx = em.iload(slot);
                        step('Factor', `load ${name}`, em.instructions[idx].text);
                    } else {
                        step('Factor', `WARNING: '${name}' undeclared → push 0`);
                        em.ipush(0);
                    }
                }
                break;
            }
            default:
                em.ipush(0);
                advance();
                break;
        }
    }

    /* ── run ─────────────────────────────────────────────────────────── */
    try {
        parseProgram();
    } catch (e) {
        return { bytecodes: em.output(), steps, error: e.message, tokens: lexer.tokens };
    }

    // Always ensure a final return if missing
    const insts = em.instructions.filter(i => !i.isComment);
    if (!insts.length || !insts[insts.length - 1].text.includes('return')) {
        em.vreturn();
    }

    return { bytecodes: em.output(), steps, error: null, tokens: lexer.tokens };
}

/* ─── Sample programs ────────────────────────────────────────────────── */
export const SAMPLES = {
    'Hello World': `class HelloWorld {
    public static void main(String[] args) {
        System.out.println("Hello, World!");
    }
}`,

    'Arithmetic': `class Arithmetic {
    public static void main(String[] args) {
        int a = 10;
        int b = 3;
        int sum = a + b;
        int prod = a * b;
        System.out.println(sum);
        System.out.println(prod);
    }
}`,

    'If / Else': `class IfElse {
    public static void main(String[] args) {
        int x = 10;
        int y = 20;
        if (x < y) {
            x = x + 1;
        } else {
            y = y - 1;
        }
        System.out.println(x);
    }
}`,

    'While Loop': `class WhileLoop {
    public static void main(String[] args) {
        int i = 0;
        int sum = 0;
        while (i < 10) {
            sum = sum + i;
            i++;
        }
        System.out.println(sum);
    }
}`,

    'For Loop': `class ForLoop {
    public static void main(String[] args) {
        int sum = 0;
        for (int i = 0; i < 5; i++) {
            sum = sum + i;
        }
        System.out.println(sum);
    }
}`,

    'Factorial': `class Factorial {
    public static void main(String[] args) {
        int n = 5;
        int result = 1;
        int i = 1;
        while (i <= n) {
            result = result * i;
            i++;
        }
        System.out.println(result);
    }
}`,

    'Simple (TinyPL)': `int x;
x = 5;
end`,
};
