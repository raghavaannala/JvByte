import React, { useEffect, useRef } from 'react';

const INSTR_COLOR = (instr) => {
    if (!instr) return 'var(--clr-text)';
    const i = instr.toLowerCase();
    if (i.includes('iload') || i.includes('istore')) return 'var(--clr-mem)';
    if (i.includes('iconst') || i.includes('bipush') || i.includes('sipush')) return 'var(--clr-const)';
    if (i.includes('iadd') || i.includes('isub') || i.includes('imul') || i.includes('idiv')) return 'var(--clr-arith)';
    if (i.includes('if_icmp') || i.includes('goto') || i.includes('return')) return 'var(--clr-flow)';
    return 'var(--clr-text)';
};

const INSTR_LABEL = (instr) => {
    if (!instr) return '';
    const i = instr.toLowerCase();
    if (i.includes('iload')) return 'LOAD';
    if (i.includes('istore')) return 'STORE';
    if (i.includes('iconst') || i.includes('bipush') || i.includes('sipush')) return 'PUSH';
    if (i.includes('iadd')) return 'ADD';
    if (i.includes('isub')) return 'SUB';
    if (i.includes('imul')) return 'MUL';
    if (i.includes('idiv')) return 'DIV';
    if (i.includes('if_icmp')) return 'CMP';
    if (i.includes('goto')) return 'GOTO';
    if (i.includes('return')) return 'RET';
    return 'OP';
};

export default function BytecodePanel({ bytecodes, visibleCount }) {
    const endRef = useRef(null);

    useEffect(() => {
        if (endRef.current) {
            endRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [visibleCount]);

    if (!bytecodes || bytecodes.length === 0) {
        return (
            <div className="panel-empty">
                <div className="empty-icon">⟨⟩</div>
                <p>Bytecode will appear here</p>
                <p className="hint">Write a TinyPL program and click <strong>Generate</strong></p>
            </div>
        );
    }

    const visible = bytecodes.slice(0, visibleCount);

    return (
        <div className="bytecode-list">
            {visible.map((line, idx) => {
                // Parse: "addr: instruction"
                const colonIdx = line.indexOf(':');
                const addr = colonIdx !== -1 ? line.substring(0, colonIdx).trim() : '';
                const instr = colonIdx !== -1 ? line.substring(colonIdx + 1).trim() : line;
                const color = INSTR_COLOR(instr);
                const label = INSTR_LABEL(instr);
                const isNew = idx === visibleCount - 1;

                return (
                    <div
                        key={idx}
                        className={`bytecode-row ${isNew ? 'bytecode-row--new' : ''}`}
                        style={{ '--row-color': color }}
                    >
                        <span className="addr">{addr}</span>
                        <span className="badge" style={{ background: color }}>{label}</span>
                        <span className="instr">{instr}</span>
                    </div>
                );
            })}
            <div ref={endRef} />
        </div>
    );
}
