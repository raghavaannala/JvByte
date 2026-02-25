// code.js — Bytecode emitter with scoped variable management
export class Code {
    constructor() {
        this.codeArr = [];
        this.tempArr = new Array(200);
        this.tempCodeptr = 0;
        this.addr = 0;
        this.tempMode = false;
        this.steps = [];

        // Scoped variable table: stack of {name → slot}
        this.scopeStack = [{}];
        this.nextSlot = 0;

        // Context for structural output
        this.currentClass = null;
        this.currentMethod = null;
        this.headerLines = []; // class/method header comments
    }

    // ── Scope management ──────────────────────────────
    pushScope() { this.scopeStack.push({}); }
    popScope() { this.scopeStack.pop(); }

    addVariable(name) {
        const slot = this.nextSlot++;
        this.scopeStack[this.scopeStack.length - 1][name] = slot;
        return slot;
    }

    lookupVariable(name) {
        for (let i = this.scopeStack.length - 1; i >= 0; i--) {
            if (Object.prototype.hasOwnProperty.call(this.scopeStack[i], name))
                return this.scopeStack[i][name];
        }
        throw new Error(`Variable '${name}' not declared`);
    }

    hasVariable(name) {
        for (let i = this.scopeStack.length - 1; i >= 0; i--) {
            if (Object.prototype.hasOwnProperty.call(this.scopeStack[i], name)) return true;
        }
        return false;
    }

    resetForMethod() {
        this.scopeStack = [{}];
        this.nextSlot = 0;
        // Keep addr and codeArr accumulating for the full output
    }

    // ── Emit ──────────────────────────────────────────
    get codeptr() { return this.codeArr.length; }

    gen(s, rule) {
        if (this.tempMode) {
            this.tempArr[this.tempCodeptr++] = s;
        } else {
            this.codeArr.push(s);
        }
        if (rule) this.steps.push({ rule, bytecode: s });
    }

    genComment(s) {
        const line = `; ${s}`;
        this.codeArr.push(line);
        this.steps.push({ rule: 'Structure', description: s, bytecode: line, isComment: true });
    }

    copyFromTemp(finalAddr, tempCode, tcPtr) {
        const firstAddr = parseInt(tempCode[0].substring(0, tempCode[0].indexOf(':')), 10);
        const diff = this.addr - firstAddr;
        for (let i = 0; i < tcPtr; i++) {
            const cur = tempCode[i].substring(0, tempCode[i].indexOf(':'));
            const neo = String(parseInt(cur, 10) + diff);
            this.codeArr.push(tempCode[i].replaceAll(cur, neo));
        }
        this.addr = finalAddr + diff;
    }

    backPatch(ptr, from, to) {
        // ptr can be an array index into codeArr (skip comment lines)
        this.codeArr[ptr] = this.codeArr[ptr].replace(from, to);
    }

    // Returns the index of the last non-comment instruction
    lastInstrIndex() { return this.codeArr.length - 1; }

    // ── Instruction helpers ───────────────────────────
    gotoStmt(dest) {
        const s = dest !== undefined ? `${this.addr}: goto ${dest}` : `${this.addr}: goto __`;
        this.addr += 3;
        return s;
    }

    store(slot, rule) {
        let s = slot < 4 ? `${this.addr}: istore_${slot}` : `${this.addr}: istore ${slot}`;
        this.addr += slot < 4 ? 1 : 2;
        this.gen(s, rule);
        return this.codeArr.length - 1;
    }

    load(slot, rule) {
        let s = slot < 4 ? `${this.addr}: iload_${slot}` : `${this.addr}: iload ${slot}`;
        this.addr += slot < 4 ? 1 : 2;
        this.gen(s, rule);
        return this.codeArr.length - 1;
    }

    intcode(i, rule) {
        let s;
        if (i > 127) { s = `${this.addr}: sipush ${i}`; this.addr += 3; }
        else if (i > 5) { s = `${this.addr}: bipush ${i}`; this.addr += 2; }
        else { s = `${this.addr}: iconst_${i}`; this.addr += 1; }
        this.gen(s, rule);
        return this.codeArr.length - 1;
    }

    opcode(op, rule) {
        const map = { '+': 'iadd', '-': 'isub', '*': 'imul', '/': 'idiv', '%': 'irem' };
        const s = `${this.addr}: ${map[op] || '?'}`;
        this.addr++;
        this.gen(s, rule);
        return this.codeArr.length - 1;
    }

    signcode(op, rule) {
        // op is the Token enum value
        // Token: LESSER_OP=8, GREATER_OP=7, EQ_OP=9, NOT_EQ=10, GEQ_OP=41, LEQ_OP=42
        const map = {
            8: 'if_icmpge __',   // < → jump if NOT less
            7: 'if_icmple __',   // > → jump if NOT greater
            9: 'if_icmpne __',   // == → jump if NOT equal
            10: 'if_icmpeq __',   // != → jump if equal
            41: 'if_icmpgt __',   // >= → jump if less
            42: 'if_icmplt __',   // <= → jump if greater
        };
        const s = `${this.addr}: ${map[op] || 'if_icmpne __'}`;
        this.addr += 3;
        this.gen(s, rule);
        return this.codeArr.length - 1;
    }

    // System.out.println(int)
    println(rule) {
        // getstatic java/lang/System/out Ljava/io/PrintStream;
        const g = `${this.addr}: getstatic java/lang/System/out Ljava/io/PrintStream;`;
        // We need to swap: the value is already on stack, but getstatic pushes PrintStream ref
        // Correct sequence: getstatic, swap (or: we load var again after getstatic)
        // For simplicity: assume expr result is on stack, we do:
        //   (value already computed by parseExpr before this call → on stack)
        // Actually we need: push PrintStream ref BEFORE value. So we handle it in the parser.
        this.addr += 3;
        this.gen(g, rule);

        const inv = `${this.addr}: invokevirtual java/io/PrintStream/println(I)V`;
        this.addr += 3;
        this.gen(inv, rule);
    }

    // getstatic for println — call BEFORE evaluating the argument
    getstatic(rule) {
        const s = `${this.addr}: getstatic java/lang/System/out Ljava/io/PrintStream;`;
        this.addr += 3;
        this.gen(s, rule);
        return this.codeArr.length - 1;
    }

    // invokevirtual for println — call AFTER evaluating argument
    invokevirtual(sig, rule) {
        const s = `${this.addr}: invokevirtual ${sig}`;
        this.addr += 3;
        this.gen(s, rule);
        return this.codeArr.length - 1;
    }

    ireturn(rule) {
        const s = `${this.addr}: ireturn`;
        this.addr++;
        this.gen(s, rule);
    }

    vreturn(rule) {
        const s = `${this.addr}: return`;
        this.addr++;
        this.gen(s, rule);
    }

    // ── Legacy TinyPL helpers (for backward-compatible gotoStmt with gen) ────
    genGoto(dest, rule) {
        const s = `${this.addr}: goto ${dest !== undefined ? dest : '__'}`;
        this.addr += 3;
        this.gen(s, rule);
        return this.codeArr.length - 1;
    }

    getOutput() {
        const lines = [...this.codeArr];
        // Only append return if last real instruction isn't already a return
        const last = [...lines].reverse().find(l => !l.startsWith(';'));
        if (!last || (!last.includes('return') && !last.includes('goto'))) {
            lines.push(`${this.addr}: return`);
        }
        return lines;
    }
}
