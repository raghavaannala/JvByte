import React, { useState, useCallback, useEffect, useRef } from 'react';
import { compile, SAMPLES } from './engine/parser.js';
import BytecodePanel from './components/BytecodePanel.jsx';
import ParseTracePanel from './components/ParseTracePanel.jsx';

const SPEED_OPTIONS = [
  { label: 'Slow', ms: 600 },
  { label: 'Medium', ms: 250 },
  { label: 'Fast', ms: 80 },
  { label: 'Instant', ms: 0 },
];

export default function App() {
  const [source, setSource] = useState(SAMPLES['Hello World']);
  const [selectedSample, setSelectedSample] = useState('Hello World');
  const [result, setResult] = useState(null); // { bytecodes, steps, error }
  const [visibleCount, setVisibleCount] = useState(0);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1); // index into SPEED_OPTIONS
  const intervalRef = useRef(null);

  // Compile + animate
  const generate = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);

    let compiled;
    try {
      compiled = compile(source);
    } catch (e) {
      setResult({ bytecodes: [], steps: [], error: e.message });
      setVisibleCount(0);
      return;
    }

    setResult(compiled);
    setVisibleCount(0);
    setRunning(true);

    const ms = SPEED_OPTIONS[speed].ms;

    if (ms === 0) {
      // Instant
      setVisibleCount(compiled.bytecodes.length);
      setRunning(false);
      return;
    }

    let count = 0;
    intervalRef.current = setInterval(() => {
      count++;
      setVisibleCount(count);
      if (count >= compiled.bytecodes.length) {
        clearInterval(intervalRef.current);
        setRunning(false);
      }
    }, ms);
  }, [source, speed]);

  const handleSampleChange = (e) => {
    const name = e.target.value;
    setSelectedSample(name);
    setSource(SAMPLES[name]);
    setResult(null);
    setVisibleCount(0);
  };

  const handleStop = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setRunning(false);
  };

  const handleReset = () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    setResult(null);
    setVisibleCount(0);
    setRunning(false);
  };

  // Keyboard shortcut: Ctrl+Enter to generate
  useEffect(() => {
    const handler = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') generate();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [generate]);

  // Cleanup on unmount
  useEffect(() => () => clearInterval(intervalRef.current), []);

  const totalBytecodes = result?.bytecodes?.length || 0;
  const progress = totalBytecodes ? Math.round((visibleCount / totalBytecodes) * 100) : 0;

  return (
    <div className="app">
      {/* ── Header ── */}
      <header className="app-header">
        <div className="header-brand">
          <span className="brand-icon">⚙</span>
          <div>
            <h1>Java Bytecode Generator</h1>
            <p>TinyPL → JVM Bytecode · Real-time Visualizer</p>
          </div>
        </div>
        <div className="header-controls">
          <label className="control-group">
            <span>Example</span>
            <select value={selectedSample} onChange={handleSampleChange}>
              {Object.keys(SAMPLES).map(n => <option key={n}>{n}</option>)}
            </select>
          </label>
          <label className="control-group">
            <span>Speed</span>
            <select value={speed} onChange={e => setSpeed(Number(e.target.value))}>
              {SPEED_OPTIONS.map((o, i) => <option key={i} value={i}>{o.label}</option>)}
            </select>
          </label>
          <button className="btn btn-generate" onClick={generate} disabled={running}>
            {running ? '⟳ Generating…' : '▶ Generate'}
          </button>
          {running && (
            <button className="btn btn-stop" onClick={handleStop}>■ Stop</button>
          )}
          <button className="btn btn-reset" onClick={handleReset}>↺ Reset</button>
        </div>
      </header>

      {/* ── Progress bar ── */}
      {result && (
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${progress}%` }} />
          <span className="progress-label">{visibleCount} / {totalBytecodes} instructions</span>
        </div>
      )}

      {/* ── Main grid ── */}
      <main className="workspace">
        {/* Editor */}
        <section className="panel panel--editor">
          <div className="panel-header">
            <span className="panel-title">📝 Source Code</span>
            <span className="panel-hint">TinyPL · Ctrl+Enter to run</span>
          </div>
          <div className="editor-wrap">
            <div className="line-nums" aria-hidden="true">
              {source.split('\n').map((_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>
            <textarea
              className="editor-area"
              value={source}
              onChange={e => { setSource(e.target.value); setResult(null); setVisibleCount(0); }}
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="off"
            />
          </div>
          {/* Grammar reference */}
          <div className="grammar-card">
            <div className="grammar-title">Supported Java Subset</div>
            <pre className="grammar-text">{`class Foo { }            // class declaration
public static void main  // method declaration
int x = 5;               // local var + init
if (cond) { } else { }   // conditional
while (cond) { }         // while loop
for (init; cond; upd) {} // for loop
return expr;             // return
System.out.println(x);   // print int
System.out.println("s"); // print string
x++ / x-- / x = expr    // assignment
+  -  *  /  %            // arithmetic
<  >  ==  !=  <=  >=     // comparisons`}</pre>
          </div>
        </section>

        {/* Parse trace */}
        <section className="panel panel--trace">
          <div className="panel-header">
            <span className="panel-title">🌳 Parse Trace</span>
            {result && <span className="panel-badge">{Math.min(visibleCount * 3, result.steps.length)} steps</span>}
          </div>
          <div className="panel-scroll">
            {result?.error ? (
              <div className="error-box">
                <span className="error-icon">✕</span>
                <div>
                  <strong>Parse Error</strong>
                  <p>{result.error}</p>
                </div>
              </div>
            ) : (
              <ParseTracePanel steps={result?.steps || []} visibleCount={visibleCount} />
            )}
          </div>
        </section>

        {/* Bytecode output */}
        <section className="panel panel--bytecode">
          <div className="panel-header">
            <span className="panel-title">⚡ JVM Bytecode</span>
            {result && !result.error && (
              <div className="legend">
                <span style={{ color: 'var(--clr-const)' }}>● PUSH</span>
                <span style={{ color: 'var(--clr-mem)' }}>● MEM</span>
                <span style={{ color: 'var(--clr-arith)' }}>● ARITH</span>
                <span style={{ color: 'var(--clr-flow)' }}>● CTRL</span>
              </div>
            )}
          </div>
          <div className="panel-scroll">
            {result?.error ? (
              <div className="error-box">
                <span className="error-icon">✕</span>
                <div>
                  <strong>Error</strong>
                  <p>{result.error}</p>
                </div>
              </div>
            ) : (
              <BytecodePanel bytecodes={result?.bytecodes || []} visibleCount={visibleCount} />
            )}
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="app-footer">
        <span>Java Bytecode Generator · Object-Oriented Top-Down Parser</span>
        <span>TinyPL grammar → JVM instruction set</span>
      </footer>
    </div>
  );
}
