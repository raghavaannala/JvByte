// lexer.js — Extended Lexer supporting full Java-subset tokens
import { Token, KEYWORDS, TOKEN_NAMES } from './token.js';

export class Lexer {
  constructor(source) {
    this.source = source;
    this.pos = 0;
    this.ch = ' ';
    this.ident = '';
    this.intValue = 0;
    this.strValue = '';
    this.nextToken = -1;
    this.nextChar = '';
    this.tokenStart = 0;
    this.tokenEnd = 0;
    this.tokens = [];
    // advance first character
    this.ch = this.getChar();
  }

  getChar() {
    if (this.pos < this.source.length) return this.source[this.pos++];
    return '\0';
  }

  lex() {
    // Skip whitespace and single-line comments
    for (; ;) {
      while (this.ch !== '\0' && /[\s]/.test(this.ch)) this.ch = this.getChar();
      // Skip // comments
      if (this.ch === '/' && this.source[this.pos] === '/') {
        while (this.ch !== '\0' && this.ch !== '\n') this.ch = this.getChar();
        continue;
      }
      // Skip /* */ block comments
      if (this.ch === '/' && this.source[this.pos] === '*') {
        this.ch = this.getChar(); this.ch = this.getChar(); // skip /*
        while (this.ch !== '\0') {
          if (this.ch === '*' && this.source[this.pos] === '/') {
            this.ch = this.getChar(); this.ch = this.getChar(); // skip */
            break;
          }
          this.ch = this.getChar();
        }
        continue;
      }
      break;
    }

    this.tokenStart = this.pos - 1;

    if (this.ch === '\0') {
      this.nextToken = Token.EOF;
      this._record();
      return this.nextToken;
    }

    // Identifier or keyword
    if (/[a-zA-Z_$]/.test(this.ch)) {
      this.ident = this._getIdent();
      this.nextToken = KEYWORDS[this.ident] ?? Token.ID;
      // boolean literals handled as keywords
    }
    // Integer literal
    else if (/[0-9]/.test(this.ch)) {
      this.nextToken = this._getNumToken();
    }
    // String literal
    else if (this.ch === '"') {
      this.nextToken = this._getStrLit();
    }
    // Operators and punctuation
    else {
      this.nextChar = this.ch;
      switch (this.ch) {
        case ';': this.nextToken = Token.SEMICOLON; this.ch = this.getChar(); break;
        case ',': this.nextToken = Token.COMMA; this.ch = this.getChar(); break;
        case '.': this.nextToken = Token.DOT; this.ch = this.getChar(); break;
        case '(': this.nextToken = Token.LEFT_PAREN; this.ch = this.getChar(); break;
        case ')': this.nextToken = Token.RIGHT_PAREN; this.ch = this.getChar(); break;
        case '{': this.nextToken = Token.LEFT_BRACE; this.ch = this.getChar(); break;
        case '}': this.nextToken = Token.RIGHT_BRACE; this.ch = this.getChar(); break;
        case '[': this.nextToken = Token.LEFT_BRACKET; this.ch = this.getChar(); break;
        case ']': this.nextToken = Token.RIGHT_BRACKET; this.ch = this.getChar(); break;
        case '%': this.nextToken = Token.MOD_OP; this.ch = this.getChar(); break;
        case '*': this.nextToken = Token.MULT_OP; this.ch = this.getChar(); break;
        case '+':
          this.ch = this.getChar();
          if (this.ch === '+') { this.nextToken = Token.INC_OP; this.ch = this.getChar(); }
          else { this.nextToken = Token.ADD_OP; }
          break;
        case '-':
          this.ch = this.getChar();
          if (this.ch === '-') { this.nextToken = Token.DEC_OP; this.ch = this.getChar(); }
          else { this.nextToken = Token.SUB_OP; }
          break;
        case '/':
          this.nextToken = Token.DIV_OP;
          this.ch = this.getChar();
          break;
        case '=':
          this.ch = this.getChar();
          if (this.ch === '=') { this.nextToken = Token.EQ_OP; this.ch = this.getChar(); }
          else { this.nextToken = Token.ASSIGN_OP; }
          break;
        case '!':
          this.ch = this.getChar();
          if (this.ch === '=') { this.nextToken = Token.NOT_EQ; this.ch = this.getChar(); }
          else { this.nextToken = Token.NOT_OP; }
          break;
        case '>':
          this.ch = this.getChar();
          if (this.ch === '=') { this.nextToken = Token.GEQ_OP; this.ch = this.getChar(); }
          else { this.nextToken = Token.GREATER_OP; }
          break;
        case '<':
          this.ch = this.getChar();
          if (this.ch === '=') { this.nextToken = Token.LEQ_OP; this.ch = this.getChar(); }
          else if (this.ch === '/') { this.nextToken = Token.LTDIV; this.ch = this.getChar(); }
          else { this.nextToken = Token.LESSER_OP; }
          break;
        case '&':
          this.ch = this.getChar();
          if (this.ch === '&') { this.nextToken = Token.AND_OP; this.ch = this.getChar(); }
          else throw new Error(`Unexpected character '&'`);
          break;
        case '|':
          this.ch = this.getChar();
          if (this.ch === '|') { this.nextToken = Token.OR_OP; this.ch = this.getChar(); }
          else throw new Error(`Unexpected character '|'`);
          break;
        default:
          throw new Error(`Illegal character: '${this.ch}' (code ${this.ch.charCodeAt(0)})`);
      }
    }

    this.tokenEnd = this.pos - 1;
    this._record();
    return this.nextToken;
  }

  _record() {
    this.tokens.push({
      type: this.nextToken,
      name: TOKEN_NAMES[this.nextToken] || '?',
      value: this.nextToken === Token.ID ? this.ident
        : this.nextToken === Token.INT_LIT ? String(this.intValue)
          : this.nextToken === Token.STR_LIT ? `"${this.strValue}"`
            : this.nextChar || KEYWORDS[this.ident] !== undefined ? this.ident : (TOKEN_NAMES[this.nextToken] || ''),
      start: this.tokenStart,
      end: this.tokenEnd,
    });
  }

  _getIdent() {
    let s = '';
    do { s += this.ch; this.ch = this.getChar(); }
    while (/[a-zA-Z0-9_$]/.test(this.ch));
    return s;
  }

  _getNumToken() {
    let num = 0;
    do { num = num * 10 + parseInt(this.ch, 10); this.ch = this.getChar(); }
    while (/[0-9]/.test(this.ch));
    // skip L/l suffix for long literals
    if (this.ch === 'L' || this.ch === 'l') this.ch = this.getChar();
    this.intValue = num;
    return Token.INT_LIT;
  }

  _getStrLit() {
    this.ch = this.getChar(); // skip opening "
    let s = '';
    while (this.ch !== '"' && this.ch !== '\0') {
      if (this.ch === '\\') {
        this.ch = this.getChar();
        switch (this.ch) {
          case 'n': s += '\n'; break;
          case 't': s += '\t'; break;
          default: s += this.ch;
        }
      } else {
        s += this.ch;
      }
      this.ch = this.getChar();
    }
    this.ch = this.getChar(); // skip closing "
    this.strValue = s;
    return Token.STR_LIT;
  }
}
