// token.js — Extended token set for Java-subset parser
export const Token = {
    // Punctuation
    SEMICOLON: 0,
    COMMA: 1,
    ADD_OP: 2,
    SUB_OP: 3,
    MULT_OP: 4,
    DIV_OP: 5,
    ASSIGN_OP: 6,
    GREATER_OP: 7,
    LESSER_OP: 8,
    EQ_OP: 9,
    NOT_EQ: 10,
    LEFT_PAREN: 11,
    RIGHT_PAREN: 12,
    LEFT_BRACE: 13,
    RIGHT_BRACE: 14,
    ID: 15,
    INT_LIT: 16,
    // Original TinyPL keywords
    KEY_IF: 17,
    KEY_INT: 18,
    KEY_ELSE: 19,
    KEY_FOR: 20,
    KEY_END: 21,
    LTDIV: 22,
    // Java keywords
    KEY_WHILE: 23,
    KEY_CLASS: 24,
    KEY_PUBLIC: 25,
    KEY_PRIVATE: 26,
    KEY_STATIC: 27,
    KEY_VOID: 28,
    KEY_RETURN: 29,
    KEY_BOOLEAN: 30,
    KEY_TRUE: 31,
    KEY_FALSE: 32,
    KEY_NEW: 33,
    KEY_DOUBLE: 34,
    KEY_STRING: 35,
    KEY_PROTECTED: 36,
    KEY_FINAL: 37,
    // New operators
    DOT: 38,
    INC_OP: 39,  // ++
    DEC_OP: 40,  // --
    GEQ_OP: 41,  // >=
    LEQ_OP: 42,  // <=
    AND_OP: 43,  // &&
    OR_OP: 44,  // ||
    NOT_OP: 45,  // !
    // Brackets
    LEFT_BRACKET: 46,  // [
    RIGHT_BRACKET: 47,  // ]
    // Misc
    STR_LIT: 48,  // "hello"
    MOD_OP: 49,  // %
    EOF: 99,
};

// All Java keywords → token mapping
export const KEYWORDS = {
    if: Token.KEY_IF,
    int: Token.KEY_INT,
    else: Token.KEY_ELSE,
    for: Token.KEY_FOR,
    end: Token.KEY_END,
    while: Token.KEY_WHILE,
    class: Token.KEY_CLASS,
    public: Token.KEY_PUBLIC,
    private: Token.KEY_PRIVATE,
    protected: Token.KEY_PROTECTED,
    static: Token.KEY_STATIC,
    void: Token.KEY_VOID,
    return: Token.KEY_RETURN,
    boolean: Token.KEY_BOOLEAN,
    true: Token.KEY_TRUE,
    false: Token.KEY_FALSE,
    new: Token.KEY_NEW,
    double: Token.KEY_DOUBLE,
    String: Token.KEY_STRING,
    final: Token.KEY_FINAL,
};

export const TOKEN_NAMES = {
    0: ';', 1: ',', 2: '+', 3: '-', 4: '*', 5: '/', 6: '=', 7: '>',
    8: '<', 9: '==', 10: '!=', 11: '(', 12: ')', 13: '{', 14: '}',
    15: 'id', 16: 'int_lit', 17: 'if', 18: 'int', 19: 'else', 20: 'for',
    21: 'end', 22: '</', 23: 'while', 24: 'class', 25: 'public', 26: 'private',
    27: 'static', 28: 'void', 29: 'return', 30: 'boolean', 31: 'true',
    32: 'false', 33: 'new', 34: 'double', 35: 'String', 36: 'protected',
    37: 'final', 38: '.', 39: '++', 40: '--', 41: '>=', 42: '<=',
    43: '&&', 44: '||', 45: '!', 46: '[', 47: ']', 48: 'str_lit',
    49: '%', 99: 'EOF',
};

export const TYPE_TOKENS = new Set([
    Token.KEY_INT, Token.KEY_BOOLEAN, Token.KEY_VOID,
    Token.KEY_DOUBLE, Token.KEY_STRING,
]);

export const MODIFIER_TOKENS = new Set([
    Token.KEY_PUBLIC, Token.KEY_PRIVATE, Token.KEY_PROTECTED,
    Token.KEY_STATIC, Token.KEY_FINAL,
]);
