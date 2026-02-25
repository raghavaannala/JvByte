import React, { useEffect, useRef } from 'react';

const RULE_COLORS = {
    Program: '#a371f7',
    Decls: '#79c0ff',
    Idlist: '#56d364',
    Stmts: '#e3b341',
    Stmt: '#ffa657',
    Assign: '#ff7b72',
    Cmpd: '#d2a8ff',
    Cond: '#58a6ff',
    Loop: '#3fb950',
    Rel_exp: '#f78166',
    Expr: '#b3d4ff',
    Term: '#cae8ff',
    Factor: '#6cb6ff',
};

export default function ParseTracePanel({ steps, visibleCount }) {
    const endRef = useRef(null);

    useEffect(() => {
        if (endRef.current) {
            endRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [visibleCount]);

    if (!steps || steps.length === 0) {
        return (
            <div className="panel-empty">
                <div className="empty-icon">⊢</div>
                <p>Parse steps appear here</p>
            </div>
        );
    }

    const visible = steps.slice(0, visibleCount * 3); // show more steps than bytecodes

    return (
        <div className="trace-list">
            {visible.map((step, idx) => {
                const col = RULE_COLORS[step.rule] || '#888';
                const isNew = idx === visible.length - 1;
                return (
                    <div key={idx} className={`trace-row ${isNew ? 'trace-row--new' : ''}`}>
                        <span className="trace-rule" style={{ color: col }}>
                            {step.rule}
                        </span>
                        <span className="trace-desc">{step.description}</span>
                        {step.bytecode && (
                            <span className="trace-bc">{step.bytecode}</span>
                        )}
                    </div>
                );
            })}
            <div ref={endRef} />
        </div>
    );
}
