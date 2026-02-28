import { useState, useRef, useCallback } from "react";

/* ── keyframes injected once ─────────────────────────────── */
const _s = document.createElement("style");
_s.textContent = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=DM+Mono:wght@400;500&display=swap');
  body { font-family:'DM Sans',sans-serif; background:#070a0f; margin:0; }
  @keyframes blink   { 0%,100%{opacity:1}   50%{opacity:.12} }
  @keyframes wv      { 0%,100%{height:4px}  50%{height:22px} }
  @keyframes fadeUp  { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }
  @keyframes recGlow { 0%,100%{box-shadow:0 0 0 0 #ef444418} 50%{box-shadow:0 0 0 5px #ef44440e} }
  @keyframes tin     { from{opacity:0;transform:translateX(8px)} to{opacity:1;transform:translateX(0)} }
  .anim-fadeUp  { animation: fadeUp  .22s ease both }
  .anim-recGlow { animation: recGlow 1.4s ease infinite }
  .anim-blink   { animation: blink   .7s  ease infinite }
  .wave-bar     { width:3px; border-radius:2px; background:#ef4444; animation: wv .8s ease-in-out infinite }
  input::placeholder, textarea::placeholder { color:#2a3347 !important }
  input, button, textarea { font-family:'DM Sans',sans-serif }
  .q-input { background:transparent; border:none; outline:none; width:100%; color:#dde3ee; font-size:13px }
  .sec-input { background:transparent; border:none; outline:none; width:100%; }
`;
document.head.appendChild(_s);

/* ── helpers ─────────────────────────────────────────────── */
let _sid = 0, _qid = 0;
const mkQ   = (text = "") => ({ id: ++_qid, text });
const mkSec = (pre = null) => ({
  id: ++_sid,
  title: pre?.title || "",
  sub:   pre?.sub   || "",
  questions: pre?.questions?.map(t => mkQ(t)) ?? [mkQ()],
});
const fmt = s => `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;

const PREFILL = {
  title: "HR Round — Introduction",
  sub:   "Basic background & personality questions",
  questions: [
    "Apne aap ke baare mein kuch batao (Tell me about yourself)",
    "Aapki sabse badi strengths kya hain?",
    "5 saal baad khud ko kahan dekhte ho?",
    "Aapki weakness kya hai?",
    "Yeh job kyun chahte ho?",
  ],
};

/* ── toast hook ──────────────────────────────────────────── */
function useToast() {
  const [list, setList] = useState([]);
  const add = useCallback((msg, type = "ok") => {
    const id = Date.now() + Math.random();
    setList(l => [...l, { id, msg, type }]);
    setTimeout(() => setList(l => l.filter(x => x.id !== id)), 3000);
  }, []);
  return { list, add };
}

/* ══════════════════════════════════════════════════════════
   APP
══════════════════════════════════════════════════════════ */
export default function App() {
  const [secs,     setSecs]     = useState([mkSec(PREFILL)]);
  const [blobs,    setBlobs]    = useState({});
  const [rec,      setRec]      = useState(null);   // {sid,qid,secs}
  const [showPerm, setShowPerm] = useState(false);
  const mrRef  = useRef(null);
  const tmrRef = useRef(null);
  const { list: toasts, add: toast } = useToast();

  /* CRUD */
  const addSec = () => setSecs(s => [...s, mkSec()]);
  const delSec = id => setSecs(s => s.filter(x => x.id !== id));
  const updSec = (id, f, v) => setSecs(s => s.map(x => x.id===id ? {...x,[f]:v} : x));
  const addQ   = sid => setSecs(s => s.map(x => x.id===sid ? {...x, questions:[...x.questions,mkQ()]} : x));
  const delQ   = (sid,qid) => setSecs(s => s.map(x => x.id===sid ? {...x, questions:x.questions.filter(q=>q.id!==qid)} : x));
  const updQ   = (sid,qid,v) => setSecs(s => s.map(x => x.id===sid ? {...x, questions:x.questions.map(q=>q.id===qid?{...q,text:v}:q)} : x));

  /* Recording */
  const startRec = async (sid, qid) => {
    if (rec) { toast("Pehle recording stop karo!", "err"); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio:true }); }
    catch { toast("❌ Mic permission nahi mili", "err"); setShowPerm(true); return; }

    const types = ["audio/webm;codecs=opus","audio/webm","audio/ogg","audio/mp4",""];
    const mime  = types.find(t => !t || MediaRecorder.isTypeSupported(t)) || "";
    let mr;
    try { mr = new MediaRecorder(stream, mime ? {mimeType:mime} : {}); }
    catch { mr = new MediaRecorder(stream); }

    const chunks = [];
    mr.ondataavailable = e => { if (e.data?.size > 0) chunks.push(e.data); };
    mr.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      clearInterval(tmrRef.current);
      setBlobs(b => ({ ...b, [`${sid}_${qid}`]: new Blob(chunks,{type:mr.mimeType||"audio/webm"}) }));
      setRec(null); mrRef.current = null;
      toast("✅ Recording save ho gayi!", "ok");
    };
    mr.start(250); mrRef.current = mr;
    let s = 0;
    tmrRef.current = setInterval(() => { s++; setRec(r => r ? {...r,secs:s} : r); }, 1000);
    setRec({ sid, qid, secs:0 });
    toast("🎙 Recording shuru!", "ok");
  };

  const stopRec = () => {
    if (mrRef.current && mrRef.current.state !== "inactive") mrRef.current.stop();
  };

  const playBlob = key => {
    const b = blobs[key]; if (!b) return;
    const url = URL.createObjectURL(b);
    const a = new Audio(url); a.play();
    a.onended = () => URL.revokeObjectURL(url);
    toast("▶ Playing...", "ok");
  };

  const dlOne = key => {
    const b = blobs[key]; if (!b) return;
    const [si,qi] = key.split("_");
    const sec = secs.find(s=>s.id==si);
    const q   = sec?.questions.find(q=>q.id==qi);
    const name = q?.text?.trim().slice(0,50) || "audio_"+key;
    const ext  = b.type.includes("ogg")?"ogg":b.type.includes("mp4")?"mp4":"webm";
    const url  = URL.createObjectURL(b);
    const a    = document.createElement("a");
    a.href=url; a.download=name+"."+ext;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    toast("⬇ Downloaded!", "ok");
  };

  const dlAll = () => {
    const keys = Object.keys(blobs);
    if (!keys.length) { toast("Koi recording nahi hai!", "err"); return; }
    keys.forEach((k,i) => setTimeout(()=>dlOne(k), i*500));
    toast(`⬇ ${keys.length} files download ho rahi hain...`, "ok");
  };

  const reqMic = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({audio:true});
      s.getTracks().forEach(t=>t.stop());
      setShowPerm(false); toast("✅ Mic access mil gayi!", "ok");
    } catch { toast("❌ Permission deny ho gayi","err"); }
  };

  const totalQ = secs.reduce((a,s) => a+s.questions.length, 0);
  const totalR = Object.keys(blobs).length;
  const recQText = (() => {
    if (!rec) return "";
    const s = secs.find(x=>x.id===rec.sid);
    return s?.questions.find(q=>q.id===rec.qid)?.text || "Recording...";
  })();

  return (
    <div style={{minHeight:"100vh", background:"#070a0f", color:"#dde3ee", paddingBottom: 96}}>

      {/* ── HEADER ────────────────────────────────────────── */}
      <header style={{
        position:"sticky", top:0, zIndex:50,
        background:"rgba(7,10,15,0.96)", backdropFilter:"blur(16px)",
        borderBottom:"1px solid #1a2030",
        padding:"12px 16px", display:"flex", alignItems:"center", justifyContent:"space-between",
      }}>
        {/* Logo */}
        <div style={{display:"flex", alignItems:"center", gap:10}}>
          <div style={{
            width:34, height:34, borderRadius:9, flexShrink:0,
            background:"linear-gradient(135deg,#3b82f6,#8b5cf6)",
            boxShadow:"0 0 16px #3b82f640",
            display:"flex", alignItems:"center", justifyContent:"center", fontSize:16
          }}>🎙</div>
          <span style={{fontWeight:700, fontSize:15, letterSpacing:"-0.3px"}}>
            Audio<span style={{color:"#60a5fa"}}>Quest</span>
          </span>
        </div>
        {/* Stats */}
        <div style={{display:"flex", gap:12, fontSize:11, color:"#374151"}}>
          <span>Sec <b style={{color:"#6b7280"}}>{secs.length}</b></span>
          <span>Q <b style={{color:"#6b7280"}}>{totalQ}</b></span>
          <span style={{color: totalR>0?"#34d399":"#374151"}}>
            ✓ <b style={{color: totalR>0?"#34d399":"#6b7280"}}>{totalR}</b>
          </span>
        </div>
      </header>

      {/* ── MAIN ──────────────────────────────────────────── */}
      <div style={{maxWidth:680, margin:"0 auto", padding:"20px 12px 0"}}>

        {/* Toolbar */}
        <div style={{display:"flex", alignItems:"center", gap:8, marginBottom:20, flexWrap:"wrap"}}>
          <h2 style={{flex:1, margin:0, fontSize:17, fontWeight:700, letterSpacing:"-0.3px", color:"#e2e8f0", minWidth:140}}>
            Q&amp;A Audio Recorder
          </h2>
          <GhostBtn onClick={dlAll}>⬇ All</GhostBtn>
          <BlueBtn  onClick={addSec}>＋ Add Section</BlueBtn>
        </div>

        {/* Mic Banner */}
        {showPerm && (
          <div style={{
            background:"#130d2a", border:"1px solid #6d28d938",
            borderRadius:12, padding:"10px 14px", marginBottom:14,
            display:"flex", alignItems:"center", gap:8, flexWrap:"wrap",
            fontSize:12, color:"#a78bfa",
          }}>
            <span>🎤</span>
            <span style={{flex:1, minWidth:120}}>Microphone permission chahiye — browser mein Allow karo</span>
            <div style={{display:"flex", gap:6}}>
              <GhostBtn onClick={reqMic}>Allow</GhostBtn>
              <IconBtn onClick={()=>setShowPerm(false)}>✕</IconBtn>
            </div>
          </div>
        )}

        {/* Section cards */}
        {secs.map((sec,si) => (
          <SectionCard
            key={sec.id} sec={sec} idx={si}
            blobs={blobs} rec={rec}
            onDel={delSec} onUpd={updSec}
            onAddQ={addQ}  onDelQ={delQ} onUpdQ={updQ}
            onStart={startRec} onStop={stopRec}
            onPlay={playBlob}  onDl={dlOne}
          />
        ))}

        {/* Add Section */}
        <DashBtn onClick={addSec} style={{marginBottom:12}}>＋ Add New Section</DashBtn>

        {/* Download bar */}
        <div style={{
          background:"linear-gradient(135deg,#3b82f60d,#8b5cf60d)",
          border:"1px solid #3b82f61a", borderRadius:12,
          padding:"12px 16px", display:"flex", alignItems:"center",
          justifyContent:"space-between", gap:10, flexWrap:"wrap",
        }}>
          <p style={{margin:0, fontSize:12, color:"#374151"}}>
            <b style={{color:"#6b7280"}}>{totalR}</b> recordings ready
          </p>
          <GreenBtn onClick={dlAll}>⬇ Download All</GreenBtn>
        </div>
      </div>

      {/* ── RECORDING BAR ─────────────────────────────────── */}
      <div style={{
        position:"fixed", bottom:0, left:0, right:0, zIndex:100,
        background:"#0e0505", borderTop:"2px solid #ef4444",
        padding:"10px 16px",
        display:"flex", alignItems:"center", gap:12,
        transform: rec ? "translateY(0)" : "translateY(100%)",
        transition:"transform .28s cubic-bezier(.34,1.56,.64,1)",
      }}>
        <div className="anim-blink" style={{width:9,height:9,borderRadius:"50%",background:"#ef4444",flexShrink:0}} />
        <div style={{flex:1, minWidth:0}}>
          <div style={{fontSize:9,color:"#6b7280",textTransform:"uppercase",letterSpacing:"1px"}}>🔴 Recording</div>
          <div style={{fontSize:13,fontWeight:600,color:"#e2e8f0",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>
            {recQText}
          </div>
        </div>
        {/* Waveform */}
        <div style={{display:"flex",alignItems:"center",gap:2,height:24,flexShrink:0}}>
          {[0,.08,.16,.24,.16,.08,0].map((d,i)=>(
            <div key={i} className="wave-bar" style={{animationDelay:`${d}s`}} />
          ))}
        </div>
        <div style={{fontFamily:"DM Mono,monospace",fontSize:20,fontWeight:500,color:"#ef4444",minWidth:52,textAlign:"center",flexShrink:0}}>
          {rec ? fmt(rec.secs) : "0:00"}
        </div>
        <button
          onClick={stopRec}
          style={{
            background:"#ef4444", color:"#fff", border:"none",
            borderRadius:8, padding:"8px 16px", fontWeight:700,
            fontSize:12, cursor:"pointer", flexShrink:0,
          }}
          onMouseEnter={e=>e.currentTarget.style.background="#dc2626"}
          onMouseLeave={e=>e.currentTarget.style.background="#ef4444"}
        >⏹ Stop</button>
      </div>

      {/* ── TOASTS ────────────────────────────────────────── */}
      <div style={{position:"fixed",top:62,right:12,zIndex:200,display:"flex",flexDirection:"column",gap:6,pointerEvents:"none",maxWidth:280}}>
        {toasts.map(t=>(
          <div key={t.id} style={{
            background:"#0c1018", borderRadius:10, padding:"8px 13px",
            fontSize:12, color:"#dde3ee", animation:"tin .22s ease",
            border:`1px solid ${t.type==="ok"?"#05966938":"#ef444438"}`,
          }}>{t.msg}</div>
        ))}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════
   SECTION CARD
══════════════════════════════════════════════════════════ */
function SectionCard({sec,idx,blobs,rec,onDel,onUpd,onAddQ,onDelQ,onUpdQ,onStart,onStop,onPlay,onDl}) {
  return (
    <div className="anim-fadeUp" style={{
      background:"#0c1018", border:"1px solid #1a2030",
      borderRadius:14, marginBottom:12, overflow:"hidden",
    }}>
      {/* Section header */}
      <div style={{
        background:"#090d14", borderBottom:"1px solid #1a2030",
        padding:"11px 14px", display:"flex", alignItems:"center", gap:10,
      }}>
        <div style={{
          width:26, height:26, borderRadius:7, flexShrink:0,
          background:"linear-gradient(135deg,#3b82f614,#8b5cf614)",
          border:"1px solid #3b82f62a",
          display:"flex", alignItems:"center", justifyContent:"center",
          fontSize:10, fontWeight:700, color:"#60a5fa", fontFamily:"DM Mono,monospace",
        }}>{String(idx+1).padStart(2,"0")}</div>

        <div style={{flex:1, minWidth:0}}>
          <input
            className="sec-input"
            style={{fontSize:13, fontWeight:600, color:"#e2e8f0"}}
            placeholder="Section title (e.g. HR Round)"
            value={sec.title}
            onChange={e=>onUpd(sec.id,"title",e.target.value)}
          />
          <input
            className="sec-input"
            style={{fontSize:11, color:"#374151", marginTop:2}}
            placeholder="Headline / description (optional)"
            value={sec.sub}
            onChange={e=>onUpd(sec.id,"sub",e.target.value)}
          />
        </div>

        <button
          onClick={()=>onDel(sec.id)}
          style={{
            background:"transparent", border:"1px solid #f8717120",
            color:"#f87171", borderRadius:7, padding:"4px 10px",
            fontSize:11, fontWeight:600, cursor:"pointer", flexShrink:0,
          }}
          onMouseEnter={e=>e.currentTarget.style.background="#f8717110"}
          onMouseLeave={e=>e.currentTarget.style.background="transparent"}
        >✕</button>
      </div>

      {/* Questions */}
      <div style={{display:"flex",flexDirection:"column",gap:6,padding:"10px 12px"}}>
        {sec.questions.map((q,qi)=>{
          const key   = `${sec.id}_${q.id}`;
          const isRec = rec?.qid === q.id;
          const done  = !!blobs[key];
          return (
            <div
              key={q.id}
              className={isRec ? "anim-recGlow" : ""}
              style={{
                display:"flex", alignItems:"center", gap:6,
                padding:"9px 10px", borderRadius:10,
                background: isRec?"#180707": done?"#071410":"#090d14",
                border:`1px solid ${isRec?"#ef4444":done?"#05966938":"#1a2030"}`,
                flexWrap:"wrap",
              }}
            >
              {/* Index */}
              <span style={{fontFamily:"DM Mono,monospace",fontSize:10,color:"#2d3748",flexShrink:0,minWidth:16}}>
                {qi+1}.
              </span>

              {/* Question text */}
              <input
                className="q-input"
                style={{flex:1, minWidth:80}}
                placeholder="Apna question yahan likho..."
                value={q.text}
                onChange={e=>onUpdQ(sec.id,q.id,e.target.value)}
              />

              {/* Status + actions row — always visible */}
              <div style={{display:"flex",alignItems:"center",gap:4,flexShrink:0}}>
                {/* Chip */}
                <span style={{
                  fontSize:9, fontWeight:700, padding:"2px 6px", borderRadius:20,
                  fontFamily:"DM Mono,monospace",
                  background: isRec?"#1a0707":done?"#0d1f18":"#0f1624",
                  color:      isRec?"#f87171":done?"#34d399":"#374151",
                  border:     isRec?"1px solid #ef444428":done?"1px solid #05966928":"none",
                }}>
                  {isRec?"● REC":done?"✓ Done":"○"}
                </span>

                {/* Buttons */}
                {done && <>
                  <IconBtn variant="play" title="Play"     onClick={()=>onPlay(key)}>▶</IconBtn>
                  <IconBtn variant="dl"   title="Download" onClick={()=>onDl(key)}>⬇</IconBtn>
                </>}
                {isRec
                  ? <IconBtn variant="stop" title="Stop"   onClick={onStop}>⏹</IconBtn>
                  : <IconBtn variant="mic"  title={done?"Re-record":"Record"} onClick={()=>onStart(sec.id,q.id)}>🎙</IconBtn>
                }
                <IconBtn title="Delete" onClick={()=>onDelQ(sec.id,q.id)}>✕</IconBtn>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add question */}
      <DashBtn onClick={()=>onAddQ(sec.id)} style={{margin:"0 12px 10px", width:"calc(100% - 24px)"}}>
        ＋ Add Question
      </DashBtn>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════
   SHARED UI PRIMITIVES
══════════════════════════════════════════════════════════ */
const btnBase = {border:"none",borderRadius:8,fontWeight:600,cursor:"pointer",display:"inline-flex",alignItems:"center",gap:5,padding:"7px 14px",fontSize:12,transition:"all .14s"};

function BlueBtn({onClick,children}) {
  return <button style={{...btnBase,background:"#3b82f6",color:"#fff"}}
    onClick={onClick}
    onMouseEnter={e=>e.currentTarget.style.background="#2563eb"}
    onMouseLeave={e=>e.currentTarget.style.background="#3b82f6"}
  >{children}</button>;
}
function GreenBtn({onClick,children}) {
  return <button style={{...btnBase,background:"#059669",color:"#fff"}}
    onClick={onClick}
    onMouseEnter={e=>e.currentTarget.style.background="#047857"}
    onMouseLeave={e=>e.currentTarget.style.background="#059669"}
  >{children}</button>;
}
function GhostBtn({onClick,children}) {
  return <button style={{...btnBase,background:"#0f1421",color:"#6b7280",border:"1px solid #1e2738"}}
    onClick={onClick}
    onMouseEnter={e=>e.currentTarget.style.color="#9ca3af"}
    onMouseLeave={e=>e.currentTarget.style.color="#6b7280"}
  >{children}</button>;
}
function DashBtn({onClick,children,style:extra={}}) {
  const [hov,setHov]=useState(false);
  return <button
    onClick={onClick}
    style={{
      display:"block",background:"transparent",
      border:`1px dashed ${hov?"#3b82f638":"#1a2030"}`,
      borderRadius:9,padding:"8px 12px",fontSize:11,
      color:hov?"#60a5fa":"#374151",cursor:"pointer",
      width:"100%",textAlign:"left",transition:"all .16s",
      ...extra,
    }}
    onMouseEnter={()=>setHov(true)}
    onMouseLeave={()=>setHov(false)}
  >{children}</button>;
}

const ICON_STYLES = {
  mic:  {border:"1px solid #ef444428", color:"#f87171", hov:"#f8717110"},
  stop: {border:"1px solid #ef4444",   color:"#f87171", hov:"#ef444420", bg:"#1a070740"},
  play: {border:"1px solid #05966928", color:"#34d399", hov:"#05966910"},
  dl:   {border:"1px solid #3b82f628", color:"#60a5fa", hov:"#3b82f610"},
  def:  {border:"1px solid #1a2030",   color:"#374151", hov:"#161d2e"},
};
function IconBtn({variant,onClick,title,children}) {
  const [hov,setHov]=useState(false);
  const s = ICON_STYLES[variant] || ICON_STYLES.def;
  return <button
    title={title} onClick={onClick}
    style={{
      width:27,height:27,borderRadius:7,cursor:"pointer",
      display:"flex",alignItems:"center",justifyContent:"center",
      fontSize:11,transition:"all .13s",
      background: hov ? s.hov : (s.bg||"transparent"),
      border:s.border, color:s.color,
    }}
    onMouseEnter={()=>setHov(true)}
    onMouseLeave={()=>setHov(false)}
  >{children}</button>;
}