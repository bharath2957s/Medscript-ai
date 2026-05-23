import React, { useState, useRef, useEffect, useCallback } from 'react';
import Cropper from 'react-easy-crop';
import { motion, AnimatePresence } from 'motion/react';
import {
  Upload, Camera, AlertTriangle, CheckCircle2, ShieldAlert,
  FileText, Activity, History, Loader2, X, Sun, Contrast,
  RotateCcw, Download, ChevronRight, MessageCircle, Send,
  Scan, Type, Scissors, ZoomIn, ZoomOut, FlipHorizontal,
  Lock, Bot, User, Shield, Zap, Cpu, Eye, Sparkles, PenLine, Trash2, Undo2, Save
} from 'lucide-react';
import { validatePrescription, validatePrescriptionFromText, chatWithGemini } from './services/gemini';
import { downloadPDFReport } from './utils/pdfExport';
import { maskImageForPrivacy } from './utils/imageMasking';
import { ValidationResponse, ChatMessage, HistoryEntry } from './types';

// ─── Color Palette Panel ─────────────────────────────────────────────────────
function ColorPalettePanel() {
  const colors = [
    { hex: '#E43D12', name: 'RED' },
    { hex: '#D6536D', name: 'ROSE' },
    { hex: '#FFA2B6', name: 'PINK' },
    { hex: '#EFB11D', name: 'AMBER' },
    { hex: '#EBE9E1', name: 'BEIGE' },
  ];
  return (
    <div style={{
      position: 'fixed', right: 0, top: '50%', transform: 'translateY(-50%)',
      zIndex: 50, display: 'flex', flexDirection: 'column',
      gap: 0, borderRadius: '16px 0 0 16px', overflow: 'hidden',
      boxShadow: '-4px 0 32px rgba(0,0,0,0.1)',
    }}>
      {colors.map(c => (
        <motion.div key={c.hex}
          whileHover={{ width: 64, paddingRight: 10 }}
          initial={{ width: 14 }}
          style={{
            width: 14, height: 52, background: c.hex, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
            overflow: 'hidden', transition: 'width 0.2s ease',
          }}>
          <span style={{ fontSize: 8, fontWeight: 800, color: c.hex === '#EBE9E1' ? '#1A1008' : '#fff', whiteSpace: 'nowrap', letterSpacing: '0.12em', opacity: 0.9, paddingRight: 2 }}>{c.name}</span>
        </motion.div>
      ))}
    </div>
  );
}

// ─── Chatbot Component ────────────────────────────────────────────────────────
function Chatbot({ result }: { result: ValidationResponse | null }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([{
    role: 'assistant',
    content: result
      ? `Hello! I've analyzed the prescription for ${result.prescription.patientName || 'the patient'}. I found ${result.prescription.medications.length} medication(s) and ${result.alerts.length} safety alert(s). What would you like to know?`
      : `Hello! I'm your MedScript AI assistant. Upload a prescription to get started, then I can answer questions about medications, interactions, and more.`,
    timestamp: new Date()
  }]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const buildContext = () => {
    if (!result) return 'No prescription has been analyzed yet.';
    const rx = result.prescription;
    return `PRESCRIPTION SUMMARY:
Patient: ${rx.patientName || 'Unknown'}, Age: ${rx.patientAge || 'Unknown'}
Doctor: ${rx.doctorName || 'Unknown'}, Reg: ${rx.doctorRegNo || rx.kmcNo || 'N/A'}
Date: ${rx.date || 'Not specified'}
Medications: ${rx.medications.map(m => `${m.name} ${m.dosage} ${m.frequency} for ${m.duration}`).join('; ')}
${rx.labTests?.length ? 'Lab tests: ' + rx.labTests.join(', ') : ''}
Alerts (${result.alerts.length}): ${result.alerts.map(a => `[${a.severity.toUpperCase()}] ${a.message}`).join('; ')}
Tamper status: ${result.tamperStatus.isAuthentic ? 'Authentic' : 'Flagged'} (${result.tamperStatus.confidence}% confidence)
Clinical notes: ${rx.patientHistory || 'None'}`.trim();
  };

  const sendMessage = async () => {
    if (!input.trim() || thinking) return;
    const userMsg: ChatMessage = { role: 'user', content: input.trim(), timestamp: new Date() };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setThinking(true);
    try {
      const text = await chatWithGemini(input.trim(), buildContext());
      setMessages(prev => [...prev, { role: 'assistant', content: text, timestamp: new Date() }]);
    } catch {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Sorry, I could not reach the AI right now. Please try again.', timestamp: new Date() }]);
    } finally { setThinking(false); }
  };

  const quickQuestions = ['Any drug interactions?', 'Is this prescription valid?', 'Explain the medications', 'Any dosage concerns?'];

  return (
    <>
      <motion.button onClick={() => setOpen(true)} whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.92 }}
        style={{
          position: 'fixed', bottom: 32, right: 32, zIndex: 50,
          width: 60, height: 60, borderRadius: 20,
          background: '#E43D12', border: 'none',
          boxShadow: '0 8px 32px rgba(228,61,18,0.4)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#fff', cursor: 'pointer'
        }}>
        <MessageCircle size={24} />
        {result && result.alerts.length > 0 && (
          <span style={{
            position: 'absolute', top: -6, right: -6,
            width: 20, height: 20, borderRadius: '50%',
            background: '#D6536D', fontSize: 9, fontWeight: 800,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            border: '2px solid #EBE9E1', color: '#fff'
          }}>{result.alerts.length}</span>
        )}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: 0.94 }}
            style={{
              position: 'fixed', bottom: 108, right: 32, zIndex: 50,
              width: 380, maxHeight: 560,
              background: 'rgba(255,255,255,0.97)',
              backdropFilter: 'blur(24px)',
              border: '1px solid rgba(0,0,0,0.08)',
              borderRadius: 24,
              boxShadow: '0 24px 64px rgba(0,0,0,0.15)',
              display: 'flex', flexDirection: 'column', overflow: 'hidden'
            }}>
            {/* Header */}
            <div style={{ padding: '16px 20px', background: '#E43D12', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 32, height: 32, borderRadius: 10, background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Bot size={16} color="#fff" />
                </div>
                <div>
                  <p style={{ fontFamily: 'Syne, sans-serif', fontWeight: 700, fontSize: 13, color: '#fff' }}>MedScript AI Chat</p>
                  <p style={{ fontSize: 10, color: 'rgba(255,255,255,0.7)' }}>Gemini-powered assistant</p>
                </div>
              </div>
              <button onClick={() => setOpen(false)} style={{ padding: 6, background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: 8, color: '#fff', cursor: 'pointer' }}>
                <X size={14} />
              </button>
            </div>

            {/* Messages */}
            <div style={{ flex: 1, overflow: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
              {messages.map((msg, i) => (
                <div key={i} style={{ display: 'flex', gap: 8, justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
                  {msg.role === 'assistant' && (
                    <div style={{ width: 28, height: 28, borderRadius: 8, background: '#E43D12', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 2 }}>
                      <Bot size={13} color="#fff" />
                    </div>
                  )}
                  <div style={{
                    maxWidth: '75%', padding: '10px 14px', borderRadius: msg.role === 'user' ? '16px 4px 16px 16px' : '4px 16px 16px 16px',
                    background: msg.role === 'user' ? '#E43D12' : '#F5F3EE',
                    color: msg.role === 'user' ? '#fff' : '#1A1008',
                    fontSize: 12, lineHeight: 1.6, fontWeight: 500,
                  }}>{msg.content}</div>
                  {msg.role === 'user' && (
                    <div style={{ width: 28, height: 28, borderRadius: 8, background: '#EFB11D', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 2 }}>
                      <User size={13} color="#fff" />
                    </div>
                  )}
                </div>
              ))}
              {thinking && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <div style={{ width: 28, height: 28, borderRadius: 8, background: '#E43D12', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Bot size={13} color="#fff" />
                  </div>
                  <div style={{ padding: '10px 16px', borderRadius: '4px 16px 16px 16px', background: '#F5F3EE', display: 'flex', gap: 5, alignItems: 'center' }}>
                    {[0, 0.2, 0.4].map(d => <motion.div key={d} animate={{ opacity: [0.3,1,0.3] }} transition={{ repeat: Infinity, duration: 1, delay: d }} style={{ width: 6, height: 6, borderRadius: '50%', background: '#E43D12' }} />)}
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>

            {!result && (
              <div style={{ padding: '0 12px 8px', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {quickQuestions.map(q => (
                  <button key={q} onClick={() => setInput(q)}
                    style={{ padding: '5px 10px', background: '#F5F3EE', border: '1px solid rgba(0,0,0,0.08)', borderRadius: 20, fontSize: 10, fontWeight: 600, color: '#4A3C2E', cursor: 'pointer' }}>{q}</button>
                ))}
              </div>
            )}

            <div style={{ padding: 12, borderTop: '1px solid rgba(0,0,0,0.08)', display: 'flex', gap: 8 }}>
              <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && sendMessage()}
                placeholder="Ask about this prescription..."
                style={{ flex: 1, background: '#F5F3EE', border: '1px solid rgba(0,0,0,0.08)', borderRadius: 12, padding: '10px 14px', fontSize: 12, color: '#1A1008', outline: 'none', fontFamily: 'inherit', fontWeight: 500 }} />
              <button onClick={sendMessage} disabled={!input.trim() || thinking}
                style={{ width: 40, height: 40, borderRadius: 12, background: '#E43D12', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: (!input.trim() || thinking) ? 0.4 : 1 }}>
                <Send size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// ─── Camera Capture Component ─────────────────────────────────────────────────
function CameraCapture({ onCapture }: { onCapture: (dataUrl: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<'init' | 'requesting' | 'live' | 'preview'>('init');
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [camError, setCamError] = useState<string | null>(null);

  const startCamera = async () => {
    setCamError(null);
    setPhase('requesting');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCamError('Camera not supported in this browser.'); setPhase('init'); return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play(); }
      setPhase('live');
    } catch (err: any) {
      setPhase('init');
      if (err.name === 'NotAllowedError') {
        setCamError('Camera permission denied. Please allow camera access in your browser settings, then try again.');
      } else if (err.name === 'NotFoundError') {
        setCamError('No camera found on your device.');
      } else {
        setCamError('Camera access failed: ' + (err.message || 'Unknown error.'));
      }
    }
  };

  const stopCamera = () => { streamRef.current?.getTracks().forEach(t => t.stop()); streamRef.current = null; };
  const capture = () => {
    const video = videoRef.current; const canvas = canvasRef.current;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    const url = canvas.toDataURL('image/jpeg', 0.92);
    setCapturedUrl(url); stopCamera(); setPhase('preview');
  };
  const confirm = () => { if (capturedUrl) onCapture(capturedUrl); };
  const retake = () => { setCapturedUrl(null); setPhase('init'); };
  useEffect(() => () => stopCamera(), []);

  const containerStyle: React.CSSProperties = {
    background: 'rgba(255,255,255,0.6)',
    border: '1.5px solid rgba(0,0,0,0.1)',
    borderRadius: 20, overflow: 'hidden'
  };

  if (phase === 'requesting') return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      style={{ ...containerStyle, aspectRatio: '3/4', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
      <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}>
        <Camera size={36} color="#E43D12" />
      </motion.div>
      <p style={{ fontFamily: 'Syne, sans-serif', fontWeight: 700, fontSize: 14, color: '#1A1008' }}>Requesting Permission...</p>
      <p style={{ fontSize: 11, color: '#8A7A6A', textAlign: 'center', maxWidth: 200, lineHeight: 1.6 }}>Allow camera access when your browser asks</p>
    </motion.div>
  );

  if (phase === 'live') return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ ...containerStyle, position: 'relative', aspectRatio: '3/4' }}>
        <video ref={videoRef} style={{ width: '100%', height: '100%', objectFit: 'cover' }} autoPlay playsInline muted />
        {/* Viewfinder overlay */}
        <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', top: 20, left: 20, width: 30, height: 30, borderTop: '2px solid #E43D12', borderLeft: '2px solid #E43D12', borderRadius: '4px 0 0 0' }} />
          <div style={{ position: 'absolute', top: 20, right: 20, width: 30, height: 30, borderTop: '2px solid #E43D12', borderRight: '2px solid #E43D12', borderRadius: '0 4px 0 0' }} />
          <div style={{ position: 'absolute', bottom: 80, left: 20, width: 30, height: 30, borderBottom: '2px solid #E43D12', borderLeft: '2px solid #E43D12', borderRadius: '0 0 0 4px' }} />
          <div style={{ position: 'absolute', bottom: 80, right: 20, width: 30, height: 30, borderBottom: '2px solid #E43D12', borderRight: '2px solid #E43D12', borderRadius: '0 0 4px 0' }} />
        </div>
        <div style={{ position: 'absolute', inset: '0 0 0 0', bottom: 16, display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 12 }}>
          <button onClick={retake} style={{ padding: '8px 20px', background: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(12px)', border: '1px solid rgba(0,0,0,0.1)', borderRadius: 12, color: '#1A1008', fontSize: 11, fontWeight: 700, cursor: 'pointer' }}>Cancel</button>
          <button onClick={capture} style={{ width: 64, height: 64, borderRadius: '50%', background: '#fff', border: '4px solid #E43D12', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 20px rgba(228,61,18,0.4)' }}>
            <Camera size={24} color="#E43D12" />
          </button>
        </div>
      </div>
      <canvas ref={canvasRef} style={{ display: 'none' }} />
    </motion.div>
  );

  if (phase === 'preview' && capturedUrl) return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ ...containerStyle, position: 'relative', aspectRatio: '3/4' }}>
        <img src={capturedUrl} alt="Captured" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        <div style={{ position: 'absolute', top: 12, left: 12, padding: '4px 12px', background: '#E43D12', borderRadius: 8, fontSize: 9, fontWeight: 800, color: '#fff', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Preview</div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button onClick={retake} style={{ flex: 1, padding: '12px', background: 'rgba(255,255,255,0.7)', border: '1.5px solid rgba(0,0,0,0.1)', borderRadius: 14, fontSize: 11, fontWeight: 700, color: '#4A3C2E', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, textTransform: 'uppercase', letterSpacing: '0.05em' }}><RotateCcw size={13} />Retake</button>
        <button onClick={confirm} style={{ flex: 1, padding: '12px', background: '#E43D12', border: 'none', borderRadius: 14, fontSize: 11, fontWeight: 700, color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, textTransform: 'uppercase', letterSpacing: '0.05em', boxShadow: '0 4px 20px rgba(228,61,18,0.3)' }}><CheckCircle2 size={13} />Use Photo</button>
      </div>
    </motion.div>
  );

  // Init state
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      {camError && (
        <div style={{ marginBottom: 12, padding: '12px 16px', background: 'rgba(228,61,18,0.08)', border: '1px solid rgba(228,61,18,0.25)', borderRadius: 14, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <AlertTriangle size={14} color="#E43D12" style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <p style={{ fontSize: 11, fontWeight: 700, color: '#E43D12', marginBottom: 4 }}>Camera Access Issue</p>
            <p style={{ fontSize: 11, color: '#4A3C2E', lineHeight: 1.5 }}>{camError}</p>
            <p style={{ fontSize: 10, color: '#8A7A6A', marginTop: 6, lineHeight: 1.5 }}>💡 Go to browser Settings → Privacy → Camera, and allow this site.</p>
          </div>
        </div>
      )}
      <div onClick={startCamera} style={{ ...containerStyle, aspectRatio: '3/4', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20, cursor: 'pointer', border: '1.5px dashed rgba(228,61,18,0.4)', background: 'rgba(228,61,18,0.03)', transition: 'all 0.2s' }}
        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(228,61,18,0.07)'; (e.currentTarget as HTMLElement).style.borderColor = 'rgba(228,61,18,0.7)'; }}
        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(228,61,18,0.03)'; (e.currentTarget as HTMLElement).style.borderColor = 'rgba(228,61,18,0.4)'; }}>
        <div style={{ width: 80, height: 80, background: 'rgba(228,61,18,0.1)', border: '1.5px solid rgba(228,61,18,0.3)', borderRadius: 24, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Camera size={32} color="#E43D12" />
        </div>
        <div style={{ textAlign: 'center' }}>
          <p style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 14, color: '#1A1008', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Open Camera</p>
          <p style={{ fontSize: 11, color: '#8A7A6A', marginTop: 5 }}>Click to capture prescription</p>
        </div>
      </div>
    </motion.div>
  );
}

// ─── Short Summary Component ──────────────────────────────────────────────────
function ShortSummary({ result }: { result: ValidationResponse }) {
  const rx = result.prescription;
  const highAlerts = result.alerts.filter(a => a.severity === 'high');
  const medAlerts = result.alerts.filter(a => a.severity === 'medium');
  const [speaking, setSpeaking] = React.useState(false);

  const speakSummary = () => {
    if (!('speechSynthesis' in window)) { alert('Speech synthesis not supported.'); return; }
    window.speechSynthesis.cancel();
    const medsText = rx.medications.map((m, i) => `${i+1}. ${m.name}, ${m.dosage}, take ${m.frequency}${m.duration ? ` for ${m.duration}` : ''}.`).join(' ');
    const warningsText = [...highAlerts, ...medAlerts].map(a => `Warning: ${a.message}`).join('. ');
    const fullText = `Medicines to take: ${medsText}${warningsText ? ` Important warnings: ${warningsText}` : ''}`;
    const utter = new SpeechSynthesisUtterance(fullText);
    utter.rate = 0.95; utter.pitch = 1;
    utter.onstart = () => setSpeaking(true);
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utter);
  };
  const stopSpeaking = () => { window.speechSynthesis.cancel(); setSpeaking(false); };

  const parseFrequency = (frequency: string, instructions?: string): { morning: boolean; afternoon: boolean; evening: boolean; night: boolean } => {
    const f = (frequency + ' ' + (instructions || '')).toLowerCase();
    const isTID = /\btid\b|three times|3 times|thrice/.test(f);
    const isBID = /\bbid\b|twice|two times|2 times/.test(f);
    const isQID = /\bqid\b|four times|4 times/.test(f);
    const isOD  = /\bod\b|once daily|once a day|1 time|one time/.test(f);
    const hasMorning   = /morning|breakfast|8\s*am|wake/.test(f);
    const hasAfternoon = /afternoon|lunch|1\s*pm|noon|midday/.test(f);
    const hasEvening   = /evening|dinner|6\s*pm|supper/.test(f);
    const hasNight     = /night|bedtime|sleep|10\s*pm|hs\b/.test(f);
    if (isQID) return { morning: true, afternoon: true, evening: true, night: true };
    if (isTID) {
      if (hasMorning && hasAfternoon && hasEvening) return { morning: true, afternoon: true, evening: true, night: false };
      if (hasMorning && hasAfternoon && hasNight)   return { morning: true, afternoon: true, evening: false, night: true };
      return { morning: true, afternoon: true, evening: false, night: true };
    }
    if (isBID) {
      if (hasMorning && hasNight)    return { morning: true, afternoon: false, evening: false, night: true };
      if (hasMorning && hasEvening)  return { morning: true, afternoon: false, evening: true, night: false };
      return { morning: true, afternoon: false, evening: false, night: true };
    }
    if (isOD) {
      if (hasNight)    return { morning: false, afternoon: false, evening: false, night: true };
      if (hasEvening)  return { morning: false, afternoon: false, evening: true, night: false };
      return { morning: true, afternoon: false, evening: false, night: false };
    }
    if (hasMorning || hasAfternoon || hasEvening || hasNight)
      return { morning: hasMorning, afternoon: hasAfternoon, evening: hasEvening, night: hasNight };
    const lower = f.trim();
    if (/1/.test(lower)) return { morning: true, afternoon: false, evening: false, night: false };
    if (/2/.test(lower)) return { morning: true, afternoon: false, evening: false, night: true };
    if (/3/.test(lower)) return { morning: true, afternoon: true, evening: false, night: true };
    if (/4/.test(lower)) return { morning: true, afternoon: true, evening: true, night: true };
    return { morning: true, afternoon: false, evening: false, night: false };
  };

  const cardStyle: React.CSSProperties = {
    background: 'rgba(255,255,255,0.75)',
    backdropFilter: 'blur(16px)',
    border: '1px solid rgba(255,255,255,0.9)',
    borderRadius: 20,
    boxShadow: '0 4px 24px rgba(0,0,0,0.06)',
    padding: 24, marginBottom: 16
  };

  return (
    <div>
      {/* Header */}
      <div style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <p style={{ fontSize: 9, fontWeight: 800, color: '#E43D12', textTransform: 'uppercase', letterSpacing: '0.15em', marginBottom: 4 }}>Patient</p>
          <h3 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 22, color: '#1A1008' }}>{rx.patientName || 'Unknown Patient'}</h3>
          {rx.patientAge && <p style={{ fontSize: 12, color: '#8A7A6A', marginTop: 2 }}>Age: {rx.patientAge} · Prescribed: {rx.date || '—'}</p>}
        </div>
        <motion.button onClick={speaking ? stopSpeaking : speakSummary} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
          style={{ padding: '10px 18px', borderRadius: 14, background: speaking ? '#D6536D' : '#E43D12', border: 'none', color: '#fff', fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, boxShadow: '0 4px 16px rgba(228,61,18,0.3)' }}>
          {speaking ? <><X size={13} />Stop</> : <><Activity size={13} />Read Aloud</>}
        </motion.button>
      </div>

      {/* High alerts */}
      {highAlerts.length > 0 && (
        <div style={{ ...cardStyle, background: 'rgba(228,61,18,0.06)', border: '1px solid rgba(228,61,18,0.2)', padding: '16px 20px' }}>
          <p style={{ fontSize: 9, fontWeight: 800, color: '#E43D12', textTransform: 'uppercase', letterSpacing: '0.15em', marginBottom: 10 }}>⚠ High Priority Warnings</p>
          {highAlerts.map((a, i) => (
            <div key={i} style={{ padding: '10px 14px', background: 'rgba(228,61,18,0.08)', borderLeft: '3px solid #E43D12', borderRadius: '0 10px 10px 0', marginBottom: 8 }}>
              <p style={{ fontSize: 12, fontWeight: 700, color: '#E43D12' }}>{a.message}</p>
              <p style={{ fontSize: 11, color: '#4A3C2E', marginTop: 4, lineHeight: 1.5 }}>{a.description}</p>
            </div>
          ))}
        </div>
      )}

      {/* Medications */}
      <div style={cardStyle}>
        <p style={{ fontSize: 9, fontWeight: 800, color: '#E43D12', textTransform: 'uppercase', letterSpacing: '0.15em', marginBottom: 16 }}>💊 Your Medications</p>
        {rx.medications.map((med, i) => {
          const slots = parseFrequency(med.frequency, med.instructions);
          const timeSlots = [
            { label: '☀️', name: 'Morning', active: slots.morning },
            { label: '🌤️', name: 'Afternoon', active: slots.afternoon },
            { label: '🌆', name: 'Evening', active: slots.evening },
            { label: '🌙', name: 'Night', active: slots.night },
          ];
          return (
            <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}
              style={{ padding: '16px', background: '#F9F7F2', borderRadius: 14, marginBottom: 12, border: '1px solid rgba(0,0,0,0.05)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                <div>
                  <p style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 15, color: '#1A1008', textTransform: 'uppercase' }}>{med.name}</p>
                  <p style={{ fontSize: 11, color: '#8A7A6A', marginTop: 3 }}>{med.dosage}{med.duration ? ` · ${med.duration}` : ''}</p>
                </div>
                <span style={{ fontSize: 9, fontWeight: 700, color: '#E43D12', background: 'rgba(228,61,18,0.1)', padding: '4px 10px', borderRadius: 8, textTransform: 'uppercase', letterSpacing: '0.05em', flexShrink: 0 }}>{med.frequency}</span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {timeSlots.map(slot => (
                  <div key={slot.name} style={{ flex: 1, padding: '6px 4px', borderRadius: 8, background: slot.active ? 'rgba(228,61,18,0.1)' : 'transparent', border: `1.5px solid ${slot.active ? 'rgba(228,61,18,0.35)' : 'rgba(0,0,0,0.06)'}`, textAlign: 'center', transition: 'all 0.2s' }}>
                    <div style={{ fontSize: 14 }}>{slot.label}</div>
                    <div style={{ fontSize: 8, fontWeight: 700, color: slot.active ? '#E43D12' : '#C0B8AC', textTransform: 'uppercase', letterSpacing: '0.08em', marginTop: 2 }}>{slot.name.slice(0,3)}</div>
                  </div>
                ))}
              </div>
              {med.instructions && <p style={{ marginTop: 10, fontSize: 11, color: '#4A3C2E', background: 'rgba(239,177,29,0.1)', border: '1px solid rgba(239,177,29,0.25)', borderRadius: 8, padding: '6px 10px' }}>📋 {med.instructions}</p>}
            </motion.div>
          );
        })}
      </div>

      {/* Medium alerts */}
      {medAlerts.length > 0 && (
        <div style={cardStyle}>
          <p style={{ fontSize: 9, fontWeight: 800, color: '#EFB11D', textTransform: 'uppercase', letterSpacing: '0.15em', marginBottom: 10 }}>ℹ Caution Notices</p>
          {medAlerts.map((a, i) => (
            <div key={i} style={{ padding: '10px 14px', background: 'rgba(239,177,29,0.08)', borderLeft: '3px solid #EFB11D', borderRadius: '0 10px 10px 0', marginBottom: 8 }}>
              <p style={{ fontSize: 12, fontWeight: 700, color: '#B8860B' }}>{a.message}</p>
              <p style={{ fontSize: 11, color: '#4A3C2E', marginTop: 4, lineHeight: 1.5 }}>{a.description}</p>
            </div>
          ))}
        </div>
      )}

      {/* Lab tests */}
      {rx.labTests && rx.labTests.length > 0 && (
        <div style={cardStyle}>
          <p style={{ fontSize: 9, fontWeight: 800, color: '#E43D12', textTransform: 'uppercase', letterSpacing: '0.15em', marginBottom: 12 }}>🔬 Lab Tests Required</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {rx.labTests.map((t, i) => (
              <span key={i} style={{ padding: '7px 14px', background: 'rgba(214,83,109,0.1)', border: '1px solid rgba(214,83,109,0.25)', borderRadius: 10, fontSize: 11, fontWeight: 700, color: '#D6536D', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{t}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Manual Redaction Modal ───────────────────────────────────────────────────
function ManualRedactionModal({
  imageDataUrl,
  onSave,
  onClose,
}: {
  imageDataUrl: string;
  onSave: (redactedDataUrl: string) => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [brushSize, setBrushSize] = useState<8 | 20 | 40>(20);
  const [undoStack, setUndoStack] = useState<ImageData[]>([]);
  const lastPos = useRef<{ x: number; y: number } | null>(null);

  // Load image onto canvas once mounted
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      // Size canvas to image natural dimensions for lossless export
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);
    };
    img.src = imageDataUrl;
  }, [imageDataUrl]);

  // Escape key closes modal
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const getCanvasPos = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const clientX = 'touches' in e ? e.touches[0].clientX : (e as React.MouseEvent).clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : (e as React.MouseEvent).clientY;
    return { x: (clientX - rect.left) * scaleX, y: (clientY - rect.top) * scaleY };
  };

  const saveSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    setUndoStack(prev => [...prev.slice(-19), snap]); // keep last 20 snapshots
  };

  const startDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    saveSnapshot();
    setIsDrawing(true);
    const pos = getCanvasPos(e);
    lastPos.current = pos;
    // Draw a single dot on click
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, brushSize / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas) return;
    const pos = getCanvasPos(e);
    const prev = lastPos.current || pos;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    lastPos.current = pos;
  };

  const endDraw = () => { setIsDrawing(false); lastPos.current = null; };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas) return;
    const snap = undoStack[undoStack.length - 1];
    ctx.putImageData(snap, 0, 0);
    setUndoStack(prev => prev.slice(0, -1));
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas) return;
    saveSnapshot();
    const img = new Image();
    img.onload = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0); };
    img.src = imageDataUrl;
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onSave(canvas.toDataURL('image/jpeg', 0.92));
  };

  const brushSizes: { label: string; value: 8 | 20 | 40 }[] = [
    { label: 'S', value: 8 },
    { label: 'M', value: 20 },
    { label: 'L', value: 40 },
  ];

  const overlayStyle: React.CSSProperties = {
    position: 'fixed', inset: 0, zIndex: 150,
    background: 'rgba(26,16,8,0.88)',
    backdropFilter: 'blur(8px)',
    display: 'flex', flexDirection: 'column',
    alignItems: 'center', justifyContent: 'center',
    padding: 20,
  };

  const toolbarStyle: React.CSSProperties = {
    width: '100%', maxWidth: 860,
    background: 'rgba(255,255,255,0.97)',
    border: '1px solid rgba(0,0,0,0.1)',
    borderRadius: '16px 16px 0 0',
    padding: '12px 18px',
    display: 'flex', alignItems: 'center', gap: 10,
    flexWrap: 'wrap',
    boxShadow: '0 -4px 24px rgba(0,0,0,0.15)',
  };

  const btnBase: React.CSSProperties = {
    padding: '6px 14px', borderRadius: 8, fontSize: 10, fontWeight: 700,
    textTransform: 'uppercase', letterSpacing: '0.06em', cursor: 'pointer',
    display: 'flex', alignItems: 'center', gap: 5, border: 'none',
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={overlayStyle}>

      {/* Header badge */}
      <div style={{ width: '100%', maxWidth: 860, display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 30, height: 30, borderRadius: 9, background: '#E43D12', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <PenLine size={14} color="#fff" />
          </div>
          <div>
            <p style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 14, color: '#fff' }}>Manual Redaction</p>
            <p style={{ fontSize: 10, color: 'rgba(255,255,255,0.55)', marginTop: 1 }}>Paint black over sensitive regions • Press Esc to cancel</p>
          </div>
        </div>
        <button onClick={onClose}
          style={{ width: 32, height: 32, borderRadius: 9, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.15)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <X size={14} />
        </button>
      </div>

      {/* Canvas area */}
      <div style={{ width: '100%', maxWidth: 860, flex: 1, minHeight: 0, overflow: 'auto', background: '#111', borderRadius: '0', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid rgba(255,255,255,0.08)', cursor: 'crosshair' }}>
        <canvas
          ref={canvasRef}
          style={{ maxWidth: '100%', maxHeight: 'calc(100vh - 220px)', display: 'block', touchAction: 'none', cursor: 'crosshair' }}
          onMouseDown={startDraw}
          onMouseMove={draw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={draw}
          onTouchEnd={endDraw}
        />
      </div>

      {/* Toolbar */}
      <div style={toolbarStyle}>
        {/* Brush size */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 9, fontWeight: 800, color: '#8A7A6A', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Brush</span>
          {brushSizes.map(b => (
            <button key={b.value} onClick={() => setBrushSize(b.value)}
              style={{
                ...btnBase,
                background: brushSize === b.value ? 'rgba(228,61,18,0.15)' : 'rgba(0,0,0,0.06)',
                color: brushSize === b.value ? '#E43D12' : '#4A3C2E',
                outline: brushSize === b.value ? '1.5px solid rgba(228,61,18,0.4)' : 'none',
                width: 32, padding: '6px',
                justifyContent: 'center',
              }}>
              {b.label}
            </button>
          ))}
          {/* Live brush preview */}
          <div style={{ width: 28, height: 28, borderRadius: 4, background: '#F9F7F2', border: '1px solid rgba(0,0,0,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ borderRadius: '50%', background: '#000', width: Math.min(brushSize * 0.7, 22), height: Math.min(brushSize * 0.7, 22) }} />
          </div>
        </div>

        <div style={{ flex: 1 }} />

        {/* Undo */}
        <button onClick={handleUndo} disabled={undoStack.length === 0}
          style={{ ...btnBase, background: 'rgba(0,0,0,0.06)', color: undoStack.length === 0 ? '#C0B8AC' : '#4A3C2E', opacity: undoStack.length === 0 ? 0.5 : 1 }}>
          <Undo2 size={12} />Undo
        </button>

        {/* Clear */}
        <button onClick={handleClear}
          style={{ ...btnBase, background: 'rgba(228,61,18,0.08)', color: '#E43D12' }}>
          <Trash2 size={12} />Clear Mask
        </button>

        {/* Divider */}
        <div style={{ width: 1, height: 24, background: 'rgba(0,0,0,0.1)' }} />

        {/* Save */}
        <button onClick={handleSave}
          style={{ ...btnBase, background: '#2D7A4F', color: '#fff', padding: '8px 20px', borderRadius: 10, boxShadow: '0 4px 16px rgba(45,122,79,0.35)', fontSize: 11 }}>
          <Save size={13} />Save Mask
        </button>
      </div>
    </motion.div>
  );
}

// ─── Image Editor Component ───────────────────────────────────────────────────
function ImageEditor({ originalImage, displayImage, onDisplayChange, onMask, onSendToGemini, loading, masking, maskedImage, redactedRegionCount }: {
  originalImage: string; displayImage: string;
  onDisplayChange: (img: string) => void;
  onMask: () => void;
  onSendToGemini: () => void;
  loading: boolean;
  masking: boolean;
  maskedImage: string | null;
  redactedRegionCount: number;
}) {
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [grayscale, setGrayscale] = useState(0);
  const [sharpen, setSharpen] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [cropMode, setCropMode] = useState(false);
  const [redactMode, setRedactMode] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [cropZoom, setCropZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const applyCrop = async () => {
    if (!croppedAreaPixels) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = croppedAreaPixels.width; canvas.height = croppedAreaPixels.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, croppedAreaPixels.x, croppedAreaPixels.y, croppedAreaPixels.width, croppedAreaPixels.height, 0, 0, croppedAreaPixels.width, croppedAreaPixels.height);
      onDisplayChange(canvas.toDataURL('image/jpeg', 0.92));
      setCropMode(false);
    };
    img.src = displayImage;
  };

  const applyFilters = useCallback(() => {
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current; if (!canvas) return;
      const ctx = canvas.getContext('2d'); if (!ctx) return;
      canvas.width = img.width; canvas.height = img.height;
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) grayscale(${grayscale}%)`;
      ctx.drawImage(img, 0, 0);
      if (sharpen) {
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const kernel = [0,-1,0,-1,5,-1,0,-1,0];
        const data = imageData.data; const w = canvas.width;
        const output = new Uint8ClampedArray(data);
        for (let y = 1; y < canvas.height - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            for (let c = 0; c < 3; c++) {
              let sum = 0;
              for (let ky = -1; ky <= 1; ky++)
                for (let kx = -1; kx <= 1; kx++)
                  sum += data[((y+ky)*w+(x+kx))*4+c] * kernel[(ky+1)*3+(kx+1)];
              output[(y*w+x)*4+c] = Math.min(255, Math.max(0, sum));
            }
          }
        }
        ctx.putImageData(new ImageData(output, w, canvas.height), 0, 0);
      }
      onDisplayChange(canvas.toDataURL('image/jpeg', 0.92));
    };
    img.src = originalImage;
  }, [brightness, contrast, grayscale, sharpen, originalImage]);

  useEffect(() => { applyFilters(); }, [applyFilters]);

  const reset = () => { setBrightness(100); setContrast(100); setGrayscale(0); setSharpen(false); setZoom(100); };
  const scanMode = () => { setBrightness(110); setContrast(180); setGrayscale(100); setSharpen(true); };

  const sliders = [
    { label: 'Brightness', icon: Sun, value: brightness, set: setBrightness, min: 50, max: 200 },
    { label: 'Contrast', icon: Contrast, value: contrast, set: setContrast, min: 50, max: 200 },
    { label: 'Grayscale', icon: FlipHorizontal, value: grayscale, set: setGrayscale, min: 0, max: 100 },
  ];

  const toolBtnStyle = (active?: boolean): React.CSSProperties => ({
    padding: '6px 12px', borderRadius: 8, fontSize: 9, fontWeight: 700,
    textTransform: 'uppercase' as const, letterSpacing: '0.06em', cursor: 'pointer',
    display: 'flex', alignItems: 'center', gap: 4, border: 'none',
    background: active ? 'rgba(228,61,18,0.15)' : 'rgba(0,0,0,0.06)',
    color: active ? '#E43D12' : '#4A3C2E',
    outline: active ? '1.5px solid rgba(228,61,18,0.4)' : 'none',
  });

  return (
    <div>
      {redactMode && (
        <ManualRedactionModal
          imageDataUrl={displayImage}
          onSave={(redactedUrl) => { onDisplayChange(redactedUrl); setRedactMode(false); }}
          onClose={() => setRedactMode(false)}
        />
      )}
      {/* Preview */}
      <div style={{ position: 'relative', aspectRatio: '3/4', borderRadius: 16, overflow: 'hidden', background: '#F0EDE5', border: '1.5px solid rgba(0,0,0,0.08)' }}>
        <div style={{ transform: `scale(${zoom/100})`, transformOrigin: 'center', transition: 'transform 0.2s', width: '100%', height: '100%' }}>
          <img src={displayImage} alt="Prescription" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        </div>
        {loading && (
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(235,233,225,0.9)', backdropFilter: 'blur(12px)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
            <Loader2 style={{ color: '#E43D12', animation: 'spin 0.8s linear infinite' }} size={44} />
            <p style={{ fontWeight: 700, fontSize: 11, color: '#E43D12', textTransform: 'uppercase', letterSpacing: '0.2em' }}>Analyzing with AI...</p>
          </div>
        )}
        <div style={{ position: 'absolute', bottom: 10, right: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {[{ icon: ZoomIn, action: () => setZoom(z => Math.min(z+20,200)) }, { icon: ZoomOut, action: () => setZoom(z => Math.max(z-20,50)) }].map(({ icon: Icon, action }, i) => (
            <button key={i} onClick={action} style={{ width: 30, height: 30, background: 'rgba(255,255,255,0.9)', border: '1px solid rgba(0,0,0,0.1)', borderRadius: 8, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#4A3C2E' }}>
              <Icon size={13} />
            </button>
          ))}
        </div>
      </div>
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      {/* Crop overlay */}
      {cropMode && (
        <div style={{ marginTop: 12 }}>
          <div style={{ position: 'relative', width: '100%', borderRadius: 16, overflow: 'hidden', border: '1.5px solid rgba(228,61,18,0.4)', height: 480 }}>
            <Cropper image={displayImage} crop={crop} zoom={cropZoom} minZoom={0.5} maxZoom={4} aspect={undefined} restrictPosition={false}
              onCropChange={setCrop} onZoomChange={setCropZoom} onCropComplete={(_: any, pixels: any) => setCroppedAreaPixels(pixels)}
              style={{ containerStyle: { borderRadius: '1rem', background: '#F0EDE5' }, cropAreaStyle: { border: '2px solid #E43D12', boxShadow: '0 0 0 9999em rgba(235,233,225,0.7)' } }} />
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <button onClick={() => setCropMode(false)} style={{ flex: 1, justifyContent: 'center', padding: '11px', background: 'rgba(0,0,0,0.06)', border: 'none', color: '#4A3C2E', borderRadius: 12, fontWeight: 700, fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Cancel</button>
            <button onClick={applyCrop} style={{ flex: 1, justifyContent: 'center', padding: '11px', background: '#E43D12', border: 'none', color: '#fff', borderRadius: 12, fontWeight: 700, fontSize: 11, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, textTransform: 'uppercase', letterSpacing: '0.06em', boxShadow: '0 4px 16px rgba(228,61,18,0.3)' }}><Scissors size={12} />Apply Crop</button>
          </div>
        </div>
      )}

      {/* Controls */}
      <div style={{ background: 'rgba(255,255,255,0.7)', border: '1px solid rgba(255,255,255,0.9)', borderRadius: 16, padding: 18, marginTop: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <span style={{ fontSize: 9, fontWeight: 800, color: '#8A7A6A', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Enhance Image</span>
          <div style={{ display: 'flex', gap: 5 }}>
            {[
              { label: 'Crop', icon: Scissors, action: () => setCropMode(c => !c), active: cropMode },
              { label: 'Scan', icon: Scan, action: scanMode, active: false },
              { label: 'Redact', icon: PenLine, action: () => setRedactMode(true), active: redactMode },
              { label: 'Reset', icon: RotateCcw, action: reset, active: false },
            ].map(({ label, icon: Icon, action, active }) => (
              <button key={label} onClick={action} style={toolBtnStyle(active)}><Icon size={10} />{label}</button>
            ))}
          </div>
        </div>

        {sliders.map(({ label, icon: Icon, value, set, min, max }) => (
          <div key={label} style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
              <label style={{ fontSize: 10, fontWeight: 600, color: '#8A7A6A', textTransform: 'uppercase', letterSpacing: '0.08em', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Icon size={10} />{label}
              </label>
              <span style={{ fontSize: 10, fontFamily: 'DM Mono, monospace', color: '#8A7A6A' }}>{value}%</span>
            </div>
            <input type="range" min={min} max={max} value={value} onChange={e => set(parseInt(e.target.value))} style={{ width: '100%' }} />
          </div>
        ))}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderTop: '1px solid rgba(0,0,0,0.06)', marginTop: 4 }}>
          <label style={{ fontSize: 10, fontWeight: 600, color: '#8A7A6A', textTransform: 'uppercase', letterSpacing: '0.08em', display: 'flex', alignItems: 'center', gap: 5 }}>
            <Zap size={10} />Sharpen
          </label>
          <button onClick={() => setSharpen(s => !s)} style={{ width: 42, height: 22, borderRadius: 999, position: 'relative', background: sharpen ? '#E43D12' : 'rgba(0,0,0,0.12)', border: 'none', cursor: 'pointer', transition: 'all 0.3s' }}>
            <motion.div animate={{ x: sharpen ? 22 : 3 }} style={{ position: 'absolute', top: 3, width: 16, height: 16, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 4px rgba(0,0,0,0.3)' }} />
          </button>
        </div>

        {/* Phase 1 — local OCR + masking */}
        <button onClick={onMask} disabled={loading || masking}
          style={{ width: '100%', marginTop: 14, padding: '15px', borderRadius: 14, background: (loading || masking) ? 'rgba(228,61,18,0.3)' : '#E43D12', border: 'none', color: '#fff', fontWeight: 800, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.12em', cursor: (loading || masking) ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: (loading || masking) ? 'none' : '0 6px 24px rgba(228,61,18,0.35)', transition: 'all 0.2s', opacity: (loading || masking) ? 0.6 : 1 }}>
          {masking ? <Loader2 size={18} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Eye size={18} />}
          {masking ? 'Detecting Sensitive Data…' : 'Run AI Validation'}
        </button>

        {/* Phase 2 — masked preview + send to Gemini */}
        {maskedImage && !loading && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            style={{ marginTop: 14, padding: '14px', borderRadius: 14, background: 'rgba(0,0,0,0.04)', border: '1.5px solid rgba(45,122,79,0.25)' }}>
            {/* Privacy badge */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <Lock size={12} color="#2D7A4F" />
              <span style={{ fontSize: 10, fontWeight: 800, color: '#2D7A4F', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                {redactedRegionCount} region{redactedRegionCount !== 1 ? 's' : ''} redacted — ready to send
              </span>
            </div>
            {/* Masked thumbnail */}
            <div style={{ borderRadius: 10, overflow: 'hidden', border: '1.5px solid rgba(0,0,0,0.1)', marginBottom: 10, position: 'relative' }}>
              <img src={maskedImage} alt="Masked preview" style={{ width: '100%', display: 'block', objectFit: 'contain', maxHeight: 180 }} />
              <div style={{ position: 'absolute', top: 6, left: 6, padding: '3px 9px', background: '#1A1008', borderRadius: 6, fontSize: 8, fontWeight: 800, color: '#EBE9E1', textTransform: 'uppercase', letterSpacing: '0.1em' }}>🛡 Privacy Masked</div>
            </div>
            {/* Send button */}
            <button onClick={onSendToGemini} disabled={loading}
              style={{ width: '100%', padding: '13px', borderRadius: 12, background: '#2D7A4F', border: 'none', color: '#fff', fontWeight: 800, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.1em', cursor: loading ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: '0 6px 20px rgba(45,122,79,0.35)', opacity: loading ? 0.6 : 1 }}>
              <Send size={15} />
              Send to Gemini →
            </button>
          </motion.div>
        )}

        {/* Loading overlay label while Gemini analyses */}
        {loading && (
          <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <Loader2 size={14} style={{ animation: 'spin 0.8s linear infinite', color: '#E43D12' }} />
            <span style={{ fontSize: 10, fontWeight: 700, color: '#E43D12', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Analyzing with Gemini…</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Edit Patient Details Modal ──────────────────────────────────────────────
function EditPatientDetailsModal({
  prescription,
  onSave,
  onClose,
}: {
  prescription: import('./types').PrescriptionData;
  onSave: (updated: Partial<import('./types').PrescriptionData>) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(prescription.patientName || '');
  const [phone, setPhone] = useState(prescription.phoneNumber || '');
  const [age, setAge] = useState(prescription.patientAge || '');
  const [aadhaar, setAadhaar] = useState(prescription.aadhaarNumber || '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (phone && !/^\d{10}$/.test(phone.trim())) errs.phone = 'Phone must be exactly 10 digits';
    if (age && !/^\d+$/.test(age.trim())) errs.age = 'Age must be numeric only';
    if (aadhaar && !/^\d{12}$/.test(aadhaar.trim())) errs.aadhaar = 'Aadhaar must be exactly 12 digits';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSave = () => {
    if (!validate()) return;
    onSave({
      patientName: name.trim() || undefined,
      patientAge: age.trim() || undefined,
      phoneNumber: phone.trim() || undefined,
      aadhaarNumber: aadhaar.trim() || undefined,
    });
  };

  const overlayStyle: React.CSSProperties = {
    position: 'fixed', inset: 0, zIndex: 180,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: 24,
  };

  const fieldStyle = (hasError?: boolean): React.CSSProperties => ({
    width: '100%', background: '#F9F7F2',
    border: `1.5px solid ${hasError ? 'rgba(228,61,18,0.6)' : 'rgba(0,0,0,0.08)'}`,
    borderRadius: 12, padding: '11px 14px',
    fontSize: 13, color: '#1A1008', outline: 'none',
    fontFamily: "'Space Grotesk', ui-sans-serif, system-ui, sans-serif",
    fontWeight: 500, boxSizing: 'border-box' as const,
    transition: 'border-color 0.2s',
  });

  const labelStyle: React.CSSProperties = {
    fontSize: 9, fontWeight: 800, color: '#8A7A6A',
    textTransform: 'uppercase', letterSpacing: '0.12em',
    display: 'block', marginBottom: 6,
  };

  const fields = [
    { id: 'edit-patient-name', label: 'Patient Name', value: name, set: setName, placeholder: 'Full name', type: 'text', errorKey: 'name' },
    { id: 'edit-phone', label: 'Phone Number', value: phone, set: setPhone, placeholder: '10-digit mobile number', type: 'tel', errorKey: 'phone' },
    { id: 'edit-age', label: 'Patient Age', value: age, set: setAge, placeholder: 'Age in years', type: 'text', errorKey: 'age' },
    { id: 'edit-aadhaar', label: 'Aadhaar Number', value: aadhaar, set: setAadhaar, placeholder: '12-digit Aadhaar', type: 'text', errorKey: 'aadhaar' },
  ] as const;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={overlayStyle}>
      {/* Backdrop */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        style={{ position: 'absolute', inset: 0, background: 'rgba(26,16,8,0.72)', backdropFilter: 'blur(10px)' }} />

      {/* Modal */}
      <motion.div initial={{ opacity: 0, scale: 0.95, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 16 }}
        style={{
          position: 'relative', width: '100%', maxWidth: 480,
          background: 'rgba(255,255,255,0.98)',
          backdropFilter: 'blur(24px)',
          border: '1px solid rgba(0,0,0,0.1)',
          borderRadius: 24,
          boxShadow: '0 24px 80px rgba(0,0,0,0.2)',
          overflow: 'hidden',
        }}>

        {/* Header */}
        <div style={{ padding: '20px 24px 18px', background: '#E43D12', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: 10, background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <PenLine size={15} color="#fff" />
            </div>
            <div>
              <p style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 14, color: '#fff' }}>Edit Patient Details</p>
              <p style={{ fontSize: 10, color: 'rgba(255,255,255,0.7)', marginTop: 1 }}>Correct OCR-extracted patient information</p>
            </div>
          </div>
          <button onClick={onClose}
            style={{ width: 32, height: 32, borderRadius: 9, background: 'rgba(255,255,255,0.2)', border: 'none', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '24px 24px 0' }}>
          {/* Info note */}
          <div style={{ marginBottom: 20, padding: '10px 14px', background: 'rgba(239,177,29,0.1)', border: '1px solid rgba(239,177,29,0.3)', borderRadius: 10, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <AlertTriangle size={13} color="#B8860B" style={{ flexShrink: 0, marginTop: 1 }} />
            <p style={{ fontSize: 11, color: '#4A3C2E', lineHeight: 1.5 }}>OCR values are pre-filled. Edit only the fields that need correction. Press <strong>Esc</strong> to cancel.</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {fields.map(f => (
              <div key={f.id}>
                <label htmlFor={f.id} style={labelStyle}>{f.label}</label>
                <input
                  id={f.id}
                  type={f.type}
                  value={f.value}
                  onChange={e => f.set(e.target.value as never)}
                  placeholder={f.placeholder}
                  style={fieldStyle(!!errors[f.errorKey])}
                  onFocus={e => { (e.target as HTMLInputElement).style.borderColor = '#E43D12'; }}
                  onBlur={e => { (e.target as HTMLInputElement).style.borderColor = errors[f.errorKey] ? 'rgba(228,61,18,0.6)' : 'rgba(0,0,0,0.08)'; }}
                />
                {errors[f.errorKey] && (
                  <p style={{ fontSize: 10, color: '#E43D12', fontWeight: 600, marginTop: 5 }}>{errors[f.errorKey]}</p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: '20px 24px 24px', display: 'flex', gap: 10, marginTop: 8 }}>
          <button onClick={onClose}
            style={{ flex: 1, padding: '12px', borderRadius: 14, background: 'rgba(0,0,0,0.06)', border: '1.5px solid rgba(0,0,0,0.1)', color: '#4A3C2E', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <X size={12} />Cancel
          </button>
          <motion.button onClick={handleSave} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
            style={{ flex: 2, padding: '12px', borderRadius: 14, background: '#E43D12', border: 'none', color: '#fff', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: '0 6px 24px rgba(228,61,18,0.35)' }}>
            <Save size={13} />Save Changes
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [activeView, setActiveView] = useState<'dashboard' | 'history' | 'summary'>('dashboard');
  const [inputMode, setInputMode] = useState<'image' | 'text' | 'camera'>('image');
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  const [displayImage, setDisplayImage] = useState<string | null>(null);
  const [textInput, setTextInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ValidationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>(() => {
    try { return JSON.parse(localStorage.getItem('medscript_history') || '[]'); } catch { return []; }
  });
  const [selectedHistoryItem, setSelectedHistoryItem] = useState<HistoryEntry | null>(null);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  // ── Edit patient details state ─────────────────────────────────────────────
  const [editPatientOpen, setEditPatientOpen] = useState(false);

  // ── Privacy masking state ──────────────────────────────────────────────────
  const [maskedImage, setMaskedImage] = useState<string | null>(null);
  const [maskingInProgress, setMaskingInProgress] = useState(false);
  const [redactedRegionCount, setRedactedRegionCount] = useState(0);
  const [readyToSendToGemini, setReadyToSendToGemini] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (notification) { const t = setTimeout(() => setNotification(null), 4500); return () => clearTimeout(t); }
  }, [notification]);
  useEffect(() => { localStorage.setItem('medscript_history', JSON.stringify(history)); }, [history]);

  const showNotification = (message: string, type: 'success' | 'error' | 'info' = 'info') => setNotification({ message, type });

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => { setOriginalImage(reader.result as string); setDisplayImage(reader.result as string); setResult(null); setError(null); };
      reader.readAsDataURL(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onloadend = () => { setOriginalImage(reader.result as string); setDisplayImage(reader.result as string); setResult(null); setError(null); };
      reader.readAsDataURL(file);
    }
  };

  /** Phase 1 — local OCR + canvas redaction (no network call) */
  const runMasking = async () => {
    if (!displayImage) return;
    setMaskingInProgress(true);
    setError(null);
    setMaskedImage(null);
    setReadyToSendToGemini(false);
    try {
      const { maskedDataUrl, sensitiveRegionCount } = await maskImageForPrivacy(displayImage);
      setMaskedImage(maskedDataUrl);
      setRedactedRegionCount(sensitiveRegionCount);
      setReadyToSendToGemini(true);
      showNotification(
        sensitiveRegionCount > 0
          ? `🛡 ${sensitiveRegionCount} sensitive region${sensitiveRegionCount !== 1 ? 's' : ''} redacted — review and send`
          : '🛡 No sensitive regions detected — ready to send',
        'info'
      );
    } catch (err: any) {
      setError(err.message || 'Masking failed. Please try again.');
    } finally {
      setMaskingInProgress(false);
    }
  };

  /** Phase 2 — send ONLY the masked image to Gemini */
  const sendToGemini = async () => {
    if (!maskedImage) return;
    setLoading(true); setError(null);
    try {
      const data = await validatePrescription(maskedImage);
      setResult(data);
    } catch (err: any) {
      setError(err.message || 'Failed to process prescription. Please try again with a clearer image.');
    } finally {
      setLoading(false);
    }
  };

  const processText = async () => {
    if (!textInput.trim()) return;
    setLoading(true); setError(null);
    try { const data = await validatePrescriptionFromText(textInput); setResult(data); }
    catch (err: any) { setError(err.message || 'Failed to process prescription text.'); }
    finally { setLoading(false); }
  };

  const handleApprove = () => {
    if (!result) return;
    const entry: HistoryEntry = { id: `MRX-${Math.floor(Math.random()*90000)+10000}`, date: new Date().toISOString().split('T')[0], patient: result.prescription.patientName || 'Unknown Patient', status: 'Approved', data: result };
    setHistory(prev => [entry, ...prev]);
    showNotification(`✓ Prescription approved — ID: ${entry.id}`, 'success');
    reset();
  };

  const handlePDF = async () => {
    if (!result) return;
    setLoading(true);
    try { await downloadPDFReport(result, displayImage); showNotification('PDF report downloaded.', 'success'); }
    catch { showNotification('Failed to generate PDF.', 'error'); }
    finally { setLoading(false); }
  };

  const reset = () => {
    setOriginalImage(null); setDisplayImage(null); setResult(null); setError(null); setTextInput('');
    setMaskedImage(null); setMaskingInProgress(false); setRedactedRegionCount(0); setReadyToSendToGemini(false);
  };

  const severityColor = (s: string) => s === 'high' ? { bg: 'rgba(228,61,18,0.07)', border: 'rgba(228,61,18,0.2)' } : s === 'medium' ? { bg: 'rgba(239,177,29,0.07)', border: 'rgba(239,177,29,0.25)' } : { bg: 'rgba(45,122,79,0.06)', border: 'rgba(45,122,79,0.2)' };
  const severityBadge = (s: string) => s === 'high' ? { bg: 'rgba(228,61,18,0.12)', color: '#E43D12' } : s === 'medium' ? { bg: 'rgba(239,177,29,0.12)', color: '#B8860B' } : { bg: 'rgba(45,122,79,0.12)', color: '#2D7A4F' };

  const glass: React.CSSProperties = {
    background: 'rgba(255,255,255,0.72)',
    backdropFilter: 'blur(20px)',
    WebkitBackdropFilter: 'blur(20px)',
    border: '1px solid rgba(255,255,255,0.9)',
    borderRadius: 20,
    boxShadow: '0 4px 24px rgba(0,0,0,0.06)',
  };
  const card: React.CSSProperties = { ...glass, padding: 24, marginBottom: 16 };

  return (
    <div style={{ minHeight: '100vh', background: '#EBE9E1', color: '#1A1008', fontFamily: "'Space Grotesk', ui-sans-serif, system-ui, sans-serif", position: 'relative', overflowX: 'hidden' }}>

      {/* Noise texture overlay */}
      <div style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none', opacity: 0.03,
        backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)'/%3E%3C/svg%3E")`,
        backgroundSize: '200px' }} />

      {/* Decorative blobs */}
      <div style={{ position: 'fixed', top: -120, left: -80, width: 500, height: 500, borderRadius: '50%', background: 'radial-gradient(circle, rgba(228,61,18,0.08) 0%, transparent 70%)', pointerEvents: 'none', zIndex: 0 }} />
      <div style={{ position: 'fixed', bottom: -100, right: 200, width: 400, height: 400, borderRadius: '50%', background: 'radial-gradient(circle, rgba(239,177,29,0.08) 0%, transparent 70%)', pointerEvents: 'none', zIndex: 0 }} />

      {/* Oversized BG Text */}
      <div style={{ position: 'fixed', top: 0, left: -20, zIndex: 0, pointerEvents: 'none', lineHeight: 0.85, userSelect: 'none', overflow: 'hidden' }}>
        <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 'clamp(80px,14vw,200px)', color: 'transparent', WebkitTextStroke: '1.5px rgba(228,61,18,0.1)', letterSpacing: '-0.02em', lineHeight: 0.9 }}>
          MED<br/>SCRIPT
        </div>
      </div>
      <div style={{ position: 'fixed', bottom: 40, right: 60, zIndex: 0, pointerEvents: 'none', lineHeight: 0.85, userSelect: 'none' }}>
        <div style={{ fontFamily: "'Syne', sans-serif", fontWeight: 800, fontSize: 'clamp(40px,6vw,90px)', color: 'transparent', WebkitTextStroke: '1px rgba(214,83,109,0.1)', letterSpacing: '-0.02em', textAlign: 'right' }}>
          AI v2.0
        </div>
      </div>

      {/* Color Palette Panel */}
      <ColorPalettePanel />

      {/* Dot decoration top-right */}
      <div style={{ position: 'fixed', top: 80, right: 60, zIndex: 0, pointerEvents: 'none', display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 6 }}>
        {Array.from({length: 24}).map((_,i) => <div key={i} style={{ width: 3, height: 3, borderRadius: '50%', background: 'rgba(228,61,18,0.15)' }} />)}
      </div>

      {/* Notification */}
      <AnimatePresence>
        {notification && (
          <motion.div initial={{ opacity: 0, y: -80 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -80 }}
            style={{
              position: 'fixed', top: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 200,
              padding: '13px 22px', borderRadius: 14,
              background: notification.type === 'success' ? '#2D7A4F' : notification.type === 'error' ? '#E43D12' : '#1A1008',
              boxShadow: '0 8px 40px rgba(0,0,0,0.2)',
              display: 'flex', alignItems: 'center', gap: 10,
              fontSize: 13, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap'
            }}>
            {notification.type === 'success' ? <CheckCircle2 size={16} /> : notification.type === 'error' ? <AlertTriangle size={16} /> : <Activity size={16} />}
            {notification.message}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Navigation ── */}
      <nav style={{
        position: 'sticky', top: 0, zIndex: 100,
        background: 'rgba(235,233,225,0.9)', backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
        borderBottom: '1px solid rgba(0,0,0,0.08)',
        padding: '0 40px', height: 68,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between'
      }}>
        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ width: 40, height: 40, background: '#E43D12', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 16px rgba(228,61,18,0.35)' }}>
            <Shield size={18} color="#fff" />
          </div>
          <div>
            <h1 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 17, color: '#1A1008', letterSpacing: '-0.03em' }}>MedScript AI</h1>
            <p style={{ fontFamily: 'DM Mono, monospace', fontSize: 8, color: '#E43D12', letterSpacing: '0.18em', textTransform: 'uppercase', marginTop: -1 }}>Prescription Validator v2.0</p>
          </div>
        </div>

        {/* Center Nav */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 2, padding: '5px', background: 'rgba(0,0,0,0.05)', border: '1px solid rgba(0,0,0,0.07)', borderRadius: 16 }}>
          {[
            { id: 'dashboard', label: 'Upload', icon: Upload },
            { id: 'history', label: 'History', icon: History },
            { id: 'summary', label: 'Summary', icon: FileText },
          ].map(item => (
            <button key={item.id} onClick={() => setActiveView(item.id as any)}
              style={{
                display: 'flex', alignItems: 'center', gap: 7, padding: '7px 16px', borderRadius: 11,
                fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em',
                cursor: 'pointer', border: 'none', transition: 'all 0.2s',
                background: activeView === item.id ? '#E43D12' : 'transparent',
                color: activeView === item.id ? '#fff' : '#8A7A6A',
                boxShadow: activeView === item.id ? '0 4px 16px rgba(228,61,18,0.35)' : 'none'
              }}>
              <item.icon size={12} />
              <span className="md-show">{item.label}</span>
            </button>
          ))}
        </div>

        {/* Privacy badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '7px 14px', background: 'rgba(45,122,79,0.1)', border: '1px solid rgba(45,122,79,0.2)', borderRadius: 10 }}>
          <Lock size={10} color="#2D7A4F" />
          <span style={{ fontSize: 9, fontWeight: 800, color: '#2D7A4F', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Privacy On</span>
        </div>
      </nav>

      {/* ── Main Content ── */}
      <main style={{ maxWidth: 1380, margin: '0 auto', padding: '40px 40px', position: 'relative', zIndex: 2 }}>

        {/* ── DASHBOARD ── */}
        {activeView === 'dashboard' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.6fr', gap: 28, alignItems: 'start' }}>

            {/* ── Left: Input Panel ── */}
            <div>
              {/* Section Label */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
                <div style={{ width: 32, height: 2, background: '#E43D12' }} />
                <p style={{ fontSize: 9, fontWeight: 800, color: '#E43D12', textTransform: 'uppercase', letterSpacing: '0.2em' }}>Input</p>
              </div>

              <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} style={glass}>
                <div style={{ padding: '22px 24px' }}>
                  {/* Mode Selector */}
                  <div style={{ display: 'flex', gap: 4, marginBottom: 20, background: 'rgba(0,0,0,0.05)', borderRadius: 12, padding: 4 }}>
                    {[
                      { id: 'image', label: 'Upload', icon: Upload },
                      //{ id: 'camera', label: 'Camera', icon: Camera },
                      { id: 'text', label: 'Type', icon: Type },
                    ].map(m => (
                      <button key={m.id} onClick={() => { setInputMode(m.id as any); reset(); }}
                        style={{
                          flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                          padding: '8px', borderRadius: 8, border: 'none', fontSize: 10, fontWeight: 700,
                          textTransform: 'uppercase', letterSpacing: '0.07em', cursor: 'pointer', transition: 'all 0.2s',
                          background: inputMode === m.id ? '#E43D12' : 'transparent',
                          color: inputMode === m.id ? '#fff' : '#8A7A6A',
                          boxShadow: inputMode === m.id ? '0 3px 12px rgba(228,61,18,0.3)' : 'none'
                        }}>
                        <m.icon size={11} />{m.label}
                      </button>
                    ))}
                  </div>

                  {/* Text mode */}
                  {inputMode === 'text' && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                      <textarea
                        value={textInput} onChange={e => setTextInput(e.target.value)}
                        placeholder="Paste or type prescription details here...&#10;&#10;E.g.:&#10;Patient: John Doe, 45M&#10;Dr. Jane Smith&#10;Rx: Amoxicillin 500mg TID × 7 days"
                        style={{ width: '100%', minHeight: 320, background: '#F9F7F2', border: '1.5px solid rgba(0,0,0,0.08)', borderRadius: 14, padding: '16px', fontSize: 12, color: '#1A1008', outline: 'none', fontFamily: "'DM Mono', monospace", lineHeight: 1.7, resize: 'vertical' }}
                      />
                      <button onClick={processText} disabled={!textInput.trim() || loading}
                        style={{ width: '100%', marginTop: 10, padding: '14px', borderRadius: 14, background: (!textInput.trim() || loading) ? 'rgba(228,61,18,0.3)' : '#E43D12', border: 'none', color: '#fff', fontWeight: 800, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.12em', cursor: (!textInput.trim() || loading) ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: textInput.trim() && !loading ? '0 6px 24px rgba(228,61,18,0.35)' : 'none', transition: 'all 0.2s', opacity: (!textInput.trim() || loading) ? 0.6 : 1 }}>
                        {loading ? <Loader2 size={18} style={{ animation: 'spin 0.8s linear infinite' }} /> : <Cpu size={18} />}
                        Analyze Text
                      </button>
                    </motion.div>
                  )}

                  {/* Camera mode */}
                  {inputMode === 'camera' && !originalImage && <CameraCapture onCapture={url => { setOriginalImage(url); setDisplayImage(url); setResult(null); setInputMode('image'); }} />}

                  {/* Upload area */}
                  {inputMode === 'image' && !originalImage && (
                    <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
                      onClick={() => fileInputRef.current?.click()}
                      onDrop={handleDrop} onDragOver={e => e.preventDefault()}
                      style={{ border: '2px dashed rgba(228,61,18,0.3)', borderRadius: 16, aspectRatio: '3/4', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 20, cursor: 'pointer', transition: 'all 0.2s', background: 'rgba(228,61,18,0.02)' }}
                      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = 'rgba(228,61,18,0.65)'; (e.currentTarget as HTMLElement).style.background = 'rgba(228,61,18,0.05)'; }}
                      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'rgba(228,61,18,0.3)'; (e.currentTarget as HTMLElement).style.background = 'rgba(228,61,18,0.02)'; }}>
                      <motion.div animate={{ y: [0,-8,0] }} transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }}
                        style={{ width: 80, height: 80, background: 'rgba(228,61,18,0.1)', border: '2px solid rgba(228,61,18,0.3)', borderRadius: 24, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <Upload size={32} color="#E43D12" />
                      </motion.div>
                      <div style={{ textAlign: 'center' }}>
                        <p style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 15, color: '#1A1008', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Drop Prescription</p>
                        <p style={{ fontSize: 11, color: '#8A7A6A', marginTop: 6 }}>or click to browse files</p>
                        <p style={{ fontSize: 10, color: '#C0B8AC', marginTop: 4 }}>JPG · PNG · WEBP supported</p>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {['Privacy Masked', 'Gemini AI', 'PDF Export'].map(tag => (
                          <span key={tag} style={{ fontSize: 9, fontWeight: 700, color: '#8A7A6A', background: 'rgba(0,0,0,0.06)', padding: '3px 8px', borderRadius: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{tag}</span>
                        ))}
                      </div>
                      <input type="file" ref={fileInputRef} onChange={handleFileUpload} style={{ display: 'none' }} accept="image/*" />
                    </motion.div>
                  )}

                  {/* Image editor */}
                  {originalImage && displayImage && inputMode !== 'text' && (
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                        <span style={{ fontSize: 10, fontWeight: 700, color: '#4A3C2E', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Preview & Enhance</span>
                        <button onClick={reset} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', fontSize: 10, fontWeight: 700, color: '#8A7A6A', background: 'rgba(0,0,0,0.06)', border: 'none', borderRadius: 8, cursor: 'pointer', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                          <X size={10} />Clear
                        </button>
                      </div>
                      <ImageEditor
                        originalImage={originalImage}
                        displayImage={displayImage}
                        onDisplayChange={(img) => { setDisplayImage(img); setMaskedImage(null); setReadyToSendToGemini(false); }}
                        onMask={runMasking}
                        onSendToGemini={sendToGemini}
                        loading={loading}
                        masking={maskingInProgress}
                        maskedImage={maskedImage}
                        redactedRegionCount={redactedRegionCount}
                      />
                    </motion.div>
                  )}
                </div>
              </motion.div>

              {error && (
                <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} style={{ marginTop: 12, background: 'rgba(228,61,18,0.07)', border: '1.5px solid rgba(228,61,18,0.25)', borderRadius: 14, padding: '14px 18px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                  <AlertTriangle color="#E43D12" size={15} style={{ flexShrink: 0, marginTop: 2 }} />
                  <p style={{ fontSize: 12, fontWeight: 600, color: '#E43D12', lineHeight: 1.6 }}>{error}</p>
                </motion.div>
              )}
            </div>

            {/* ── Right: Results ── */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
                <div style={{ width: 32, height: 2, background: '#D6536D' }} />
                <p style={{ fontSize: 9, fontWeight: 800, color: '#D6536D', textTransform: 'uppercase', letterSpacing: '0.2em' }}>Analysis</p>
              </div>

              <AnimatePresence mode="wait">
                {!result ? (
                  <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    style={{ ...glass, minHeight: 600, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 48, textAlign: 'center', border: '2px dashed rgba(228,61,18,0.15)' }}>
                    <motion.div animate={{ y: [0,-10,0] }} transition={{ repeat: Infinity, duration: 3.5, ease: 'easeInOut' }}
                      style={{ width: 100, height: 100, background: 'rgba(228,61,18,0.07)', border: '2px solid rgba(228,61,18,0.15)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
                      <FileText size={44} color="rgba(228,61,18,0.4)" strokeWidth={1.2} />
                    </motion.div>
                    <p style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 26, color: '#1A1008', marginBottom: 10, letterSpacing: '-0.02em' }}>Awaiting Input</p>
                    <p style={{ fontSize: 13, color: '#8A7A6A', lineHeight: 1.7, maxWidth: 280 }}>Upload or capture a prescription to begin AI-powered validation</p>
                    <div style={{ marginTop: 32, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {[
                        { icon: Lock, text: 'Patient data masked before AI processing', color: '#2D7A4F' },
                        { icon: Sparkles, text: 'Powered by Gemini AI', color: '#E43D12' },
                        { icon: Download, text: 'PDF report export available', color: '#EFB11D' }
                      ].map(({ icon: Icon, text, color }) => (
                        <div key={text} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px', background: 'rgba(0,0,0,0.04)', borderRadius: 10 }}>
                          <Icon size={12} color={color} />
                          <span style={{ fontSize: 11, color: '#4A3C2E', fontWeight: 500 }}>{text}</span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div key="results" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>

                    {/* Stats row */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, marginBottom: 20 }}>
                      {[
                        { label: 'Tamper Check', value: result.tamperStatus.isAuthentic ? 'PASSED' : 'FAILED', sub: `${result.tamperStatus.confidence}% confidence`, accent: result.tamperStatus.isAuthentic ? '#2D7A4F' : '#E43D12', bg: result.tamperStatus.isAuthentic ? 'rgba(45,122,79,0.08)' : 'rgba(228,61,18,0.08)' },
                        { label: 'Safety Alerts', value: String(result.alerts.length), sub: `${result.alerts.filter(a => a.severity === 'high').length} high severity`, accent: result.alerts.length > 0 ? '#EFB11D' : '#2D7A4F', bg: result.alerts.length > 0 ? 'rgba(239,177,29,0.08)' : 'rgba(45,122,79,0.08)' },
                        { label: 'Medications', value: String(result.prescription.medications.length), sub: result.prescription.isHandwritten ? 'Handwritten Rx' : 'Digital Rx', accent: '#D6536D', bg: 'rgba(214,83,109,0.08)' },
                      ].map((stat, i) => (
                        <motion.div key={i} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}
                          style={{ background: stat.bg, border: `1.5px solid ${stat.accent}30`, borderRadius: 16, padding: 18, position: 'relative', overflow: 'hidden' }}>
                          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: stat.accent, borderRadius: '16px 16px 0 0', opacity: 0.6 }} />
                          <p style={{ fontSize: 8, fontWeight: 800, color: '#8A7A6A', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 10 }}>{stat.label}</p>
                          <p style={{ fontFamily: 'Syne, sans-serif', fontSize: 28, fontWeight: 800, color: stat.accent, lineHeight: 1 }}>{stat.value}</p>
                          <p style={{ fontSize: 10, color: '#8A7A6A', marginTop: 5 }}>{stat.sub}</p>
                        </motion.div>
                      ))}
                    </div>

                    {/* Alerts */}
                    {result.alerts.length > 0 && (
                      <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={card}>
                        <h2 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 15, color: '#1A1008', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div style={{ background: 'rgba(228,61,18,0.1)', border: '1px solid rgba(228,61,18,0.2)', borderRadius: 10, padding: 8 }}><AlertTriangle size={14} color="#E43D12" /></div>
                          Safety & Interaction Flags
                        </h2>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {[...result.alerts].sort((a, b) => ({ high: 0, medium: 1, low: 2 }[a.severity as 'high'|'medium'|'low'] - { high: 0, medium: 1, low: 2 }[b.severity as 'high'|'medium'|'low'])).map((alert, idx) => {
                            const sc = severityColor(alert.severity);
                            const sb = severityBadge(alert.severity);
                            return (
                              <motion.div key={idx} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: idx * 0.08 }}
                                style={{ padding: '14px 18px', borderRadius: 12, background: sc.bg, border: `1px solid ${sc.border}` }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                                  <span style={{ fontSize: 9, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', padding: '3px 10px', borderRadius: 6, background: sb.bg, color: sb.color }}>{alert.severity} risk</span>
                                  <p style={{ fontSize: 9, fontFamily: 'DM Mono, monospace', color: '#8A7A6A', textTransform: 'uppercase' }}>{alert.type.replace(/-/g, ' ')}</p>
                                </div>
                                <p style={{ fontWeight: 700, fontSize: 13, color: '#1A1008' }}>{alert.message}</p>
                                <p style={{ fontSize: 11, color: '#4A3C2E', marginTop: 4, lineHeight: 1.6 }}>{alert.description}</p>
                              </motion.div>
                            );
                          })}
                        </div>
                      </motion.section>
                    )}

                    {/* Prescription Data */}
                    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={card}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
                        <h2 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 15, color: '#1A1008' }}>Prescription Data</h2>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ padding: '4px 12px', background: 'rgba(228,61,18,0.1)', border: '1px solid rgba(228,61,18,0.2)', borderRadius: 8, fontSize: 9, fontWeight: 800, color: '#E43D12', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                            {result.prescription.isHandwritten ? 'Handwritten' : 'Digital'}
                          </span>
                          <motion.button
                            id="edit-patient-details-btn"
                            onClick={() => setEditPatientOpen(true)}
                            whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }}
                            style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 12px', background: 'rgba(239,177,29,0.12)', border: '1.5px solid rgba(239,177,29,0.35)', borderRadius: 8, fontSize: 9, fontWeight: 800, color: '#B8860B', textTransform: 'uppercase', letterSpacing: '0.08em', cursor: 'pointer' }}>
                            <PenLine size={10} />Edit Details
                          </motion.button>
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
                        {[
                          { label: 'Patient Name', value: result.prescription.patientName },
                          { label: 'Doctor / Clinic', value: result.prescription.doctorName },
                          { label: 'Age', value: result.prescription.patientAge },
                          { label: 'Reg. / KMC No.', value: result.prescription.kmcNo || result.prescription.doctorRegNo, mono: true },
                          { label: 'Prescription Date', value: result.prescription.date },
                          { label: 'Phone Number', value: result.prescription.phoneNumber },
                          { label: 'Aadhaar Number', value: result.prescription.aadhaarNumber, mono: true },
                        ].map((item, i) => (
                          <div key={i}>
                            <p style={{ fontSize: 9, fontWeight: 700, color: '#8A7A6A', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 4 }}>{item.label}</p>
                            <p style={{ fontWeight: 700, fontSize: item.mono ? 12 : 14, color: item.value ? '#1A1008' : '#C0B8AC', fontFamily: item.mono ? 'DM Mono, monospace' : 'inherit' }}>{item.value || '—'}</p>
                          </div>
                        ))}
                      </div>

                      {result.prescription.patientHistory && (
                        <div style={{ marginBottom: 20, padding: '12px 16px', background: 'rgba(0,0,0,0.04)', border: '1px solid rgba(0,0,0,0.07)', borderRadius: 10 }}>
                          <p style={{ fontSize: 9, fontWeight: 700, color: '#8A7A6A', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 5 }}>Clinical Notes</p>
                          <p style={{ fontSize: 12, color: '#4A3C2E', fontStyle: 'italic', lineHeight: 1.6 }}>{result.prescription.patientHistory}</p>
                        </div>
                      )}

                      {/* Medications table */}
                      <div>
                        <div style={{ display: 'grid', gridTemplateColumns: '24px 1fr 80px 80px 80px', padding: '8px 14px', borderRadius: 8, background: 'rgba(228,61,18,0.06)', marginBottom: 4 }}>
                          {['#', 'Medication', 'Dosage', 'Freq', 'Duration'].map(h => (
                            <span key={h} style={{ fontSize: 9, fontWeight: 800, color: '#8A7A6A', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{h}</span>
                          ))}
                        </div>
                        {result.prescription.medications.map((med, idx) => (
                          <motion.div key={idx} initial={{ opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: idx * 0.06 }}
                            style={{ display: 'grid', gridTemplateColumns: '24px 1fr 80px 80px 80px', padding: '12px 14px', borderBottom: '1px solid rgba(0,0,0,0.04)', transition: 'background 0.15s', borderRadius: 6 }}
                            onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'rgba(228,61,18,0.04)'}
                            onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}>
                            <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 10, color: '#C0B8AC' }}>{String(idx+1).padStart(2,'0')}</span>
                            <span style={{ fontWeight: 700, fontSize: 12, color: '#1A1008', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{med.name}</span>
                            <span style={{ fontSize: 11, color: '#4A3C2E' }}>{med.dosage}</span>
                            <span style={{ fontFamily: 'DM Mono, monospace', fontSize: 10, color: '#8A7A6A' }}>{med.frequency}</span>
                            <span style={{ fontSize: 11, color: '#4A3C2E' }}>{med.duration}</span>
                          </motion.div>
                        ))}
                      </div>

                      {result.prescription.labTests && result.prescription.labTests.length > 0 && (
                        <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid rgba(0,0,0,0.06)' }}>
                          <p style={{ fontSize: 9, fontWeight: 700, color: '#8A7A6A', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 10 }}>Lab Tests Requested</p>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                            {result.prescription.labTests.map((test, idx) => (
                              <span key={idx} style={{ padding: '5px 12px', background: 'rgba(214,83,109,0.08)', border: '1px solid rgba(214,83,109,0.2)', borderRadius: 8, fontSize: 10, fontWeight: 700, color: '#D6536D', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{test}</span>
                            ))}
                          </div>
                        </div>
                      )}
                    </motion.section>

                    {/* Tamper Analysis */}
                    <motion.section initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} style={card}>
                      <h2 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 15, color: '#1A1008', marginBottom: 20, display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ background: result.tamperStatus.isAuthentic ? 'rgba(45,122,79,0.1)' : 'rgba(228,61,18,0.1)', border: `1px solid ${result.tamperStatus.isAuthentic ? 'rgba(45,122,79,0.25)' : 'rgba(228,61,18,0.25)'}`, borderRadius: 10, padding: 8 }}>
                          <ShieldAlert size={14} color={result.tamperStatus.isAuthentic ? '#2D7A4F' : '#E43D12'} />
                        </div>
                        Forensic Authenticity
                      </h2>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                            <span style={{ fontSize: 11, color: '#8A7A6A' }}>Status</span>
                            <span style={{ fontSize: 12, fontWeight: 800, color: result.tamperStatus.isAuthentic ? '#2D7A4F' : '#E43D12' }}>{result.tamperStatus.isAuthentic ? '✓ Authentic' : '⚠ Flagged'}</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                            <span style={{ fontSize: 11, color: '#8A7A6A' }}>Confidence</span>
                            <span style={{ fontSize: 12, fontWeight: 800, color: '#1A1008' }}>{result.tamperStatus.confidence}%</span>
                          </div>
                          <div style={{ height: 6, background: 'rgba(0,0,0,0.08)', borderRadius: 999, overflow: 'hidden', marginTop: 12 }}>
                            <motion.div initial={{ width: 0 }} animate={{ width: `${result.tamperStatus.confidence}%` }} transition={{ duration: 0.8, ease: 'easeOut' }}
                              style={{ height: '100%', borderRadius: 999, background: result.tamperStatus.isAuthentic ? '#2D7A4F' : '#E43D12' }} />
                          </div>
                          {result.tamperStatus.notes && (
                            <p style={{ fontSize: 11, color: '#4A3C2E', marginTop: 12, lineHeight: 1.6, fontStyle: 'italic' }}>{result.tamperStatus.notes}</p>
                          )}
                        </div>
                        <div>
                          {result.tamperStatus.flags.length > 0 ? (
                            <div>
                              <p style={{ fontSize: 9, fontWeight: 800, color: '#8A7A6A', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 10 }}>Detection Flags</p>
                              {result.tamperStatus.flags.map((flag, i) => (
                                <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 7 }}>
                                  <AlertTriangle size={11} color="#EFB11D" style={{ marginTop: 1, flexShrink: 0 }} />
                                  <p style={{ fontSize: 11, color: '#4A3C2E', lineHeight: 1.5 }}>{flag}</p>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px', background: 'rgba(45,122,79,0.08)', border: '1px solid rgba(45,122,79,0.2)', borderRadius: 12 }}>
                              <CheckCircle2 size={16} color="#2D7A4F" />
                              <p style={{ fontSize: 12, fontWeight: 600, color: '#2D7A4F' }}>No tampering detected</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </motion.section>

                    {/* Action buttons */}
                    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                      {[
                        { label: 'Approve Rx', icon: CheckCircle2, action: handleApprove, style: { background: '#2D7A4F', boxShadow: '0 6px 24px rgba(45,122,79,0.35)' } },
                        { label: 'Download PDF', icon: Download, action: handlePDF, style: { background: '#E43D12', boxShadow: '0 6px 24px rgba(228,61,18,0.35)' } },
                        { label: 'View Summary', icon: FileText, action: () => setActiveView('summary'), style: { background: '#EFB11D', boxShadow: '0 6px 24px rgba(239,177,29,0.35)' } },
                        { label: 'New Scan', icon: RotateCcw, action: reset, style: { background: 'rgba(0,0,0,0.08)', boxShadow: 'none', color: '#4A3C2E' } },
                      ].map(({ label, icon: Icon, action, style }) => (
                        <motion.button key={label} whileHover={{ scale: 1.02, y: -2 }} whileTap={{ scale: 0.98 }} onClick={action}
                          style={{ flex: 1, minWidth: 130, padding: '16px', borderRadius: 16, ...style, color: (style as any).color || '#fff', fontWeight: 800, fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.09em', cursor: 'pointer', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, transition: 'all 0.2s' }}>
                          <Icon size={15} />{label}
                        </motion.button>
                      ))}
                    </div>
                    {/* Edit Patient Details Modal */}
                    <AnimatePresence>
                      {editPatientOpen && (
                        <EditPatientDetailsModal
                          prescription={result.prescription}
                          onSave={(updated) => {
                            setResult(prev => prev ? {
                              ...prev,
                              prescription: { ...prev.prescription, ...updated }
                            } : prev);
                            setEditPatientOpen(false);
                            showNotification('✓ Patient details updated successfully', 'success');
                          }}
                          onClose={() => setEditPatientOpen(false)}
                        />
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}

        {/* ── HISTORY ── */}
        {activeView === 'history' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 36 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                  <div style={{ width: 40, height: 2, background: '#E43D12' }} />
                  <p style={{ fontSize: 9, fontWeight: 800, color: '#E43D12', textTransform: 'uppercase', letterSpacing: '0.2em' }}>Audit Trail</p>
                </div>
                <h2 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 36, color: '#1A1008', letterSpacing: '-0.03em', lineHeight: 1 }}>Validation History</h2>
                <p style={{ fontSize: 13, color: '#8A7A6A', marginTop: 8 }}>{history.length} record{history.length !== 1 ? 's' : ''} stored locally</p>
              </div>

              <div style={{ display: 'flex', gap: 16, alignItems: 'flex-end' }}>
                {/* Simple Summary beside History */}
                {result && (
                  <div style={{ ...glass, padding: '16px 20px', maxWidth: 280 }}>
                    <p style={{ fontSize: 9, fontWeight: 800, color: '#D6536D', textTransform: 'uppercase', letterSpacing: '0.15em', marginBottom: 8 }}>Latest Analysis</p>
                    <p style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 16, color: '#1A1008' }}>{result.prescription.patientName || 'Unknown Patient'}</p>
                    <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                      <span style={{ fontSize: 10, fontWeight: 700, color: result.tamperStatus.isAuthentic ? '#2D7A4F' : '#E43D12', background: result.tamperStatus.isAuthentic ? 'rgba(45,122,79,0.1)' : 'rgba(228,61,18,0.1)', padding: '3px 10px', borderRadius: 6 }}>
                        {result.tamperStatus.isAuthentic ? '✓ Authentic' : '⚠ Flagged'}
                      </span>
                      <span style={{ fontSize: 10, fontWeight: 700, color: '#EFB11D', background: 'rgba(239,177,29,0.1)', padding: '3px 10px', borderRadius: 6 }}>
                        {result.alerts.length} alerts
                      </span>
                    </div>
                    <button onClick={() => setActiveView('summary')} style={{ marginTop: 12, width: '100%', padding: '8px', background: '#E43D12', border: 'none', borderRadius: 10, color: '#fff', fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: '0 4px 14px rgba(228,61,18,0.3)' }}>
                      <FileText size={11} />View Summary
                    </button>
                  </div>
                )}

                <button onClick={() => { setHistory([]); localStorage.removeItem('medscript_history'); }}
                  style={{ padding: '10px 18px', borderRadius: 12, background: 'rgba(228,61,18,0.08)', border: '1.5px solid rgba(228,61,18,0.2)', color: '#E43D12', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', cursor: 'pointer' }}>
                  Clear All
                </button>
              </div>
            </div>

            <div style={glass}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1.5px solid rgba(0,0,0,0.07)' }}>
                    {['ID', 'Date', 'Patient', 'Status', 'Action'].map(h => (
                      <th key={h} style={{ padding: '14px 20px', textAlign: 'left', fontSize: 9, fontWeight: 800, color: '#8A7A6A', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {history.map((item, idx) => (
                    <motion.tr key={item.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: idx * 0.04 }}
                      style={{ borderBottom: '1px solid rgba(0,0,0,0.04)', transition: 'background 0.15s' }}
                      onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'rgba(228,61,18,0.03)'}
                      onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}>
                      <td style={{ padding: '14px 20px', fontFamily: 'DM Mono, monospace', fontSize: 11, color: '#8A7A6A' }}>{item.id}</td>
                      <td style={{ padding: '14px 20px', fontSize: 12, color: '#4A3C2E' }}>{item.date}</td>
                      <td style={{ padding: '14px 20px', fontSize: 13, fontWeight: 700, color: '#1A1008' }}>{item.patient}</td>
                      <td style={{ padding: '14px 20px' }}>
                        <span style={{ fontSize: 9, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', padding: '4px 12px', borderRadius: 8, background: item.status === 'Approved' ? 'rgba(45,122,79,0.1)' : 'rgba(239,177,29,0.1)', border: `1px solid ${item.status === 'Approved' ? 'rgba(45,122,79,0.25)' : 'rgba(239,177,29,0.25)'}`, color: item.status === 'Approved' ? '#2D7A4F' : '#B8860B' }}>{item.status}</span>
                      </td>
                      <td style={{ padding: '14px 20px' }}>
                        {item.data ? (
                          <button onClick={() => setSelectedHistoryItem(item)}
                            style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#E43D12', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
                            View <ChevronRight size={12} />
                          </button>
                        ) : <span style={{ fontSize: 10, color: '#C0B8AC', fontWeight: 700 }}>—</span>}
                      </td>
                    </motion.tr>
                  ))}
                  {history.length === 0 && (
                    <tr><td colSpan={5} style={{ padding: '80px 20px', textAlign: 'center' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, opacity: 0.25 }}>
                        <History size={40} strokeWidth={1} />
                        <p style={{ fontFamily: 'Syne, sans-serif', fontWeight: 700 }}>No records yet</p>
                      </div>
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* History Detail Modal */}
            <AnimatePresence>
              {selectedHistoryItem && selectedHistoryItem.data && (
                <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                    onClick={() => setSelectedHistoryItem(null)}
                    style={{ position: 'absolute', inset: 0, background: 'rgba(235,233,225,0.8)', backdropFilter: 'blur(12px)' }} />
                  <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }}
                    style={{ position: 'relative', width: '100%', maxWidth: 720, maxHeight: '88vh', background: 'rgba(255,255,255,0.97)', border: '1px solid rgba(0,0,0,0.1)', borderRadius: 28, boxShadow: '0 24px 80px rgba(0,0,0,0.15)', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                    <div style={{ padding: '24px 28px', borderBottom: '1px solid rgba(0,0,0,0.07)', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', background: '#E43D12' }}>
                      <div>
                        <span style={{ fontSize: 9, fontWeight: 700, color: 'rgba(255,255,255,0.7)', background: 'rgba(255,255,255,0.15)', padding: '3px 10px', borderRadius: 6, textTransform: 'uppercase', letterSpacing: '0.1em' }}>Historical Record · {selectedHistoryItem.id}</span>
                        <h2 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 26, color: '#fff', marginTop: 8 }}>{selectedHistoryItem.patient}</h2>
                        <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)', marginTop: 3 }}>Processed on {selectedHistoryItem.date}</p>
                      </div>
                      <button onClick={() => setSelectedHistoryItem(null)} style={{ padding: 8, background: 'rgba(255,255,255,0.2)', border: 'none', borderRadius: 10, color: '#fff', cursor: 'pointer' }}>
                        <X size={18} />
                      </button>
                    </div>
                    <div style={{ overflow: 'auto', padding: 28, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
                      <div style={{ background: '#F9F7F2', borderRadius: 16, padding: 22 }}>
                        <h3 style={{ fontSize: 9, fontWeight: 800, color: '#8A7A6A', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 16 }}>Medications</h3>
                        {selectedHistoryItem.data.prescription.medications.map((med, i) => (
                          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid rgba(0,0,0,0.06)', paddingBottom: 12, marginBottom: 12 }}>
                            <div>
                              <p style={{ fontWeight: 700, fontSize: 13, color: '#1A1008', textTransform: 'uppercase' }}>{med.name}</p>
                              <p style={{ fontSize: 11, color: '#8A7A6A', marginTop: 3 }}>{med.dosage} · {med.frequency}</p>
                            </div>
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#4A3C2E', background: 'rgba(0,0,0,0.06)', padding: '3px 10px', borderRadius: 8, flexShrink: 0 }}>{med.duration}</span>
                          </div>
                        ))}
                      </div>
                      <div style={{ background: '#F9F7F2', borderRadius: 16, padding: 22 }}>
                        <h3 style={{ fontSize: 9, fontWeight: 800, color: '#8A7A6A', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 16 }}>Safety Summary</h3>
                        {[
                          { label: 'Authenticity', value: selectedHistoryItem.data.tamperStatus.isAuthentic ? 'Verified' : 'Flagged', color: selectedHistoryItem.data.tamperStatus.isAuthentic ? '#2D7A4F' : '#E43D12' },
                          { label: 'Confidence', value: `${selectedHistoryItem.data.tamperStatus.confidence}%`, color: '#EFB11D' },
                          { label: 'Alerts', value: String(selectedHistoryItem.data.alerts.length), color: selectedHistoryItem.data.alerts.length > 0 ? '#EFB11D' : '#2D7A4F' },
                        ].map(s => (
                          <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, fontSize: 12 }}>
                            <span style={{ color: '#8A7A6A' }}>{s.label}</span>
                            <span style={{ fontWeight: 800, color: s.color }}>{s.value}</span>
                          </div>
                        ))}
                        <button onClick={async () => { if (selectedHistoryItem.data) { await downloadPDFReport(selectedHistoryItem.data); } }}
                          style={{ marginTop: 14, width: '100%', padding: '12px', background: '#E43D12', border: 'none', borderRadius: 12, color: '#fff', fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: '0 4px 16px rgba(228,61,18,0.3)' }}>
                          <Download size={13} />Download PDF
                        </button>
                      </div>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>
          </motion.div>
        )}

        {/* ── SIMPLE SUMMARY ── */}
        {activeView === 'summary' && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 36 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                  <div style={{ width: 40, height: 2, background: '#D6536D' }} />
                  <p style={{ fontSize: 9, fontWeight: 800, color: '#D6536D', textTransform: 'uppercase', letterSpacing: '0.2em' }}>Patient View</p>
                </div>
                <h2 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 36, color: '#1A1008', letterSpacing: '-0.03em', lineHeight: 1 }}>Simple Summary</h2>
                <p style={{ fontSize: 13, color: '#8A7A6A', marginTop: 8 }}>Easy-to-read patient-friendly prescription breakdown</p>
              </div>
              {result && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 16px', background: 'rgba(45,122,79,0.1)', border: '1px solid rgba(45,122,79,0.25)', borderRadius: 12 }}>
                  <CheckCircle2 size={14} color="#2D7A4F" />
                  <span style={{ fontSize: 11, fontWeight: 800, color: '#2D7A4F', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Analysis Ready</span>
                </div>
              )}
            </div>

            {result ? (
              <div style={{ maxWidth: 720, margin: '0 auto' }}>
                <ShortSummary result={result} />
              </div>
            ) : (
              <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
                style={{ ...glass, minHeight: 500, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 48, textAlign: 'center', border: '2px dashed rgba(214,83,109,0.2)' }}>
                <motion.div animate={{ y: [0,-10,0] }} transition={{ repeat: Infinity, duration: 3.5, ease: 'easeInOut' }}
                  style={{ width: 100, height: 100, background: 'rgba(214,83,109,0.07)', border: '2px solid rgba(214,83,109,0.15)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
                  <FileText size={44} color="rgba(214,83,109,0.4)" strokeWidth={1.2} />
                </motion.div>
                <p style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: 26, color: '#1A1008', marginBottom: 10 }}>No Prescription Analyzed Yet</p>
                <p style={{ fontSize: 13, color: '#8A7A6A', lineHeight: 1.7, maxWidth: 300 }}>Go to the <strong style={{ color: '#E43D12' }}>Upload</strong> tab, upload a prescription, and run AI validation.</p>
                <motion.button whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }} onClick={() => setActiveView('dashboard')}
                  style={{ marginTop: 28, display: 'flex', alignItems: 'center', gap: 8, padding: '14px 28px', background: '#E43D12', border: 'none', borderRadius: 16, color: '#fff', fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.09em', cursor: 'pointer', boxShadow: '0 6px 24px rgba(228,61,18,0.35)' }}>
                  <Upload size={14} />Go to Upload
                </motion.button>
              </motion.div>
            )}
          </motion.div>
        )}
      </main>

      {/* Footer */}
      <footer style={{ maxWidth: 1380, margin: '0 auto', padding: '28px 40px', borderTop: '1px solid rgba(0,0,0,0.07)', position: 'relative', zIndex: 2 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 24, height: 24, background: '#E43D12', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Shield size={11} color="#fff" />
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#4A3C2E' }}>MedScript AI v2.0</span>
            <span style={{ color: '#C0B8AC', fontSize: 10 }}>·</span>
            <span style={{ fontSize: 11, color: '#8A7A6A' }}>Powered by Gemini AI</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Lock size={10} color="#2D7A4F" />
            <span style={{ fontSize: 11, color: '#8A7A6A' }}>All data processed locally — privacy guaranteed</span>
          </div>
        </div>
      </footer>

      {/* Chatbot */}
      <Chatbot result={result} />
    </div>
  );
}
