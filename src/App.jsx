import { useState, useEffect, useRef, useCallback } from "react"

// ─── Theme ────────────────────────────────────────────────────────────────────
const C = {
  bg:"#07050a", panel:"#100c04", border:"#c9a84c22",
  gold:"#c9a84c", goldL:"#f0d080", red:"#b02030",
  green:"#27ae60", greenL:"#2ecc71", text:"#f5e6c8", muted:"#6a5a3a",
}
const fmt = n => n>=1e9?`$${(n/1e9).toFixed(1)}B`:n>=1e6?`$${(n/1e6).toFixed(1)}M`:n>=1e3?`$${(n/1e3).toFixed(1)}K`:`$${n}`
const fmtM = m => m>=100?m.toFixed(0)+"x":m>=10?m.toFixed(1)+"x":m.toFixed(2)+"x"
const randId = (n=8) => Math.random().toString(36).slice(2,2+n).toUpperCase()

// ─── Crash math ───────────────────────────────────────────────────────────────
const genCrash = () => { const r=Math.random(); if(r<0.01)return 1.00; return Math.max(1.01,parseFloat((0.97/(1-r)).toFixed(2))); }
const multAt = t => parseFloat(Math.pow(Math.E, 0.072*t).toFixed(3))

// ─── localStorage store ───────────────────────────────────────────────────────
const LS = {
  get: k => { try{const v=localStorage.getItem(k); return v?JSON.parse(v):null;}catch{return null;} },
  set: (k,v) => { try{localStorage.setItem(k,JSON.stringify(v));}catch{} },
  del: k => { try{localStorage.removeItem(k);}catch{} },
}
const getUsers = () => LS.get("rf_users")||{}
const saveUsers = u => LS.set("rf_users",u)
const getActivity = () => LS.get("rf_activity")||[]
const pushActivity = msg => { const a=getActivity(); LS.set("rf_activity",[{msg,t:new Date().toLocaleTimeString()},...a].slice(0,40)); }
const getSession = () => LS.get("rf_session")
const saveSession = s => LS.set("rf_session",s)
const clearSession = () => LS.del("rf_session")
const getRooms = () => LS.get("rf_rooms")||{}
const saveRooms = r => LS.set("rf_rooms",r)
const getSoloRooms = () => LS.get("rf_solo_rooms")||{}
const saveSoloRooms = r => LS.set("rf_solo_rooms",r)

// ─── LAN SYNC ─────────────────────────────────────────────────────────────────
// window.LAN is injected by Electron's preload.js.
// In the browser (HTML version) it's undefined — LAN features simply hidden.
const LAN_KEYS = ["rf_users","rf_rooms","rf_activity","rf_solo_rooms"]
let _lanSuppressNext = false // prevent echo loop

function lanBroadcast(key, value) {
  if (!window.LAN || _lanSuppressNext) return
  window.LAN.send({ type:"sync", key, value }).catch(()=>{})
}

function lanApplyIncoming(msg) {
  if (msg?.type !== "sync" || !LAN_KEYS.includes(msg.key)) return
  _lanSuppressNext = true
  try { localStorage.setItem(msg.key, JSON.stringify(msg.value)) } catch {}
  _lanSuppressNext = false
  // Fire storage event so React polling picks it up instantly
  window.dispatchEvent(new StorageEvent("storage", { key: msg.key }))
}

// Patch saveRooms, saveUsers, saveSoloRooms to also broadcast
const _origSaveRooms = r => { LS.set("rf_rooms",r); lanBroadcast("rf_rooms", r) }
const _origSaveUsers = u => { LS.set("rf_users",u); lanBroadcast("rf_users", u) }
const _origSaveSoloRooms = r => { LS.set("rf_solo_rooms",r); lanBroadcast("rf_solo_rooms", r) }
const _origPushActivity = msg => {
  const a=getActivity()
  const next=[{msg,t:new Date().toLocaleTimeString()},...a].slice(0,40)
  LS.set("rf_activity", next)
  lanBroadcast("rf_activity", next)
}

// Override the exported versions
const saveRoomsLAN = _origSaveRooms
const saveUsersLAN = _origSaveUsers
const saveSoloRoomsLAN = _origSaveSoloRooms

function updateBalance(username, delta, wonAmt=0, logMsg=null) {
  const users=getUsers()
  if(!users[username]) return null
  users[username].balance = Math.max(0, users[username].balance + delta)
  if(wonAmt>0) users[username].totalWon=(users[username].totalWon||0)+wonAmt
  if(logMsg){ users[username].gamesPlayed=(users[username].gamesPlayed||0)+1; _origPushActivity(`[${users[username].displayName}] ${logMsg}`); }
  saveUsersLAN(users)
  return users[username].balance
}

// ─── CSS ──────────────────────────────────────────────────────────────────────
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700;900&family=Cinzel+Decorative:wght@700&family=DM+Sans:wght@300;400;600;700&display=swap');
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent;}
body{margin:0;background:#07050a;font-family:'DM Sans',sans-serif;overflow-x:hidden;}
::-webkit-scrollbar{width:4px;}::-webkit-scrollbar-track{background:#100c04;}::-webkit-scrollbar-thumb{background:#c9a84c35;border-radius:2px;}
@keyframes popIn{from{opacity:0;transform:scale(0.85)translateY(8px)}to{opacity:1;transform:scale(1)translateY(0)}}
@keyframes fadeUp{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}}
@keyframes shimmer{0%,100%{text-shadow:0 0 15px #c9a84c50,0 0 40px #c9a84c20}50%{text-shadow:0 0 25px #c9a84c,0 0 60px #c9a84c50}}
@keyframes spin{to{transform:rotate(360deg)}}
@keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
@keyframes crashShake{0%,100%{transform:translateX(0)}25%{transform:translateX(-5px)}75%{transform:translateX(5px)}}
@keyframes logIn{from{opacity:0;transform:translateX(12px)}to{opacity:1;transform:translateX(0)}}
@keyframes greenPulse{0%,100%{box-shadow:0 4px 20px #27ae6060}50%{box-shadow:0 4px 30px #27ae60aa,0 0 50px #27ae6040}}
@keyframes countdown{0%{transform:scale(1.3);opacity:0.5}100%{transform:scale(1);opacity:1}}
@keyframes diceRoll{0%,100%{transform:rotate(-8deg)}50%{transform:rotate(8deg)}}
.hover-card:hover{border-color:#c9a84c60!important;background:#1a1308!important;transform:translateY(-2px);}
.hover-card{transition:all 0.2s;}
.btn-glow:hover{filter:brightness(1.12);transform:translateY(-1px);}
.chip-btn:hover{transform:scale(1.08);filter:brightness(1.15);}
.chip-btn{transition:transform 0.1s,filter 0.1s;}
`

// ─── UI Atoms ─────────────────────────────────────────────────────────────────
const GBtn = ({children,onClick,disabled,sm,outline,danger,full,pulse:p,style:s={}}) => (
  <button onClick={onClick} disabled={disabled} className={!disabled&&!outline?"btn-glow":""} style={{
    padding:sm?"7px 18px":"13px 32px", borderRadius:8, fontSize:sm?11:13, fontWeight:700,
    letterSpacing:sm?1:2, cursor:disabled?"not-allowed":"pointer", fontFamily:"'DM Sans',sans-serif",
    textTransform:"uppercase", transition:"all 0.2s", width:full?"100%":undefined,
    border:outline?`1px solid ${danger?"#c0392b":C.gold}`:"none",
    background:disabled?"#1a1308":danger?"#2a0808":outline?"transparent":`linear-gradient(135deg,${C.goldL},#a07820)`,
    color:disabled?C.muted:danger?"#e74c3c":outline?C.gold:"#1a0d00",
    boxShadow:disabled||outline?"none":p?`0 4px 20px #27ae6070,0 0 40px #27ae6030`:`0 4px 20px ${C.gold}40`,
    animation:p&&!disabled?"greenPulse 1.5s infinite":undefined, ...s
  }}>{children}</button>
)
const Inp = ({value,onChange,placeholder,type="text",onKeyDown,style:s={}}) => (
  <input type={type} value={value} onChange={onChange} placeholder={placeholder} onKeyDown={onKeyDown}
    style={{width:"100%",padding:"11px 14px",borderRadius:8,fontSize:13,background:"#1a1308",border:`1px solid ${C.border}`,color:C.text,outline:"none",...s}}
    onFocus={e=>e.target.style.borderColor=`${C.gold}60`}
    onBlur={e=>e.target.style.borderColor=C.border}/>
)
const Tag = ({children,color=C.gold}) => (
  <span style={{fontSize:8,letterSpacing:2,background:`${color}20`,color,padding:"2px 8px",borderRadius:10,fontWeight:700}}>{children}</span>
)

// ─── CHIP PAD — stackable bets ────────────────────────────────────────────────
// Clicking chips ADDS to total. Undo removes last chip. Clear resets.
const CHIPS = [1,5,10,25,50,100,250,500,1000]
const CHIP_COLORS = {1:"#6a5a3a",5:"#c0392b",10:"#2471a3",25:"#1e8449",50:"#8e44ad",100:"#c9a84c",250:"#e67e22",500:"#c0392b",1000:"#f0d080"}

function ChipPad({bet, setBet, stack, setStack, maxBet=Infinity}) {
  const addChip = v => {
    if(bet+v > maxBet) return
    setStack(s=>[...s,v])
    setBet(b=>b+v)
  }
  const undo = () => {
    if(!stack.length) return
    const last=stack[stack.length-1]
    setStack(s=>s.slice(0,-1))
    setBet(b=>Math.max(0,b-last))
  }
  const clear = () => { setStack([]); setBet(0) }

  return (
    <div style={{width:"100%"}}>
      {/* chip grid */}
      <div style={{display:"flex",gap:6,flexWrap:"wrap",justifyContent:"center",marginBottom:8}}>
        {CHIPS.map(v=>(
          <button key={v} className="chip-btn" onClick={()=>addChip(v)}
            disabled={bet+v>maxBet}
            style={{width:46,height:46,borderRadius:"50%",border:`2px solid ${CHIP_COLORS[v]}`,
              background:`${CHIP_COLORS[v]}25`,color:CHIP_COLORS[v],
              fontSize:10,fontWeight:800,cursor:bet+v>maxBet?"not-allowed":"pointer",
              fontFamily:"inherit",display:"flex",alignItems:"center",justifyContent:"center",
              flexDirection:"column",gap:0,opacity:bet+v>maxBet?0.4:1}}>
            <span style={{fontSize:8,lineHeight:1}}>{v>=1000?"1K":v>=500?"500":v>=250?"250":v>=100?"100":v>=50?"50":v>=25?"25":v>=10?"10":v>=5?"5":"1"}</span>
          </button>
        ))}
      </div>
      {/* total row */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"center",gap:10}}>
        <div style={{fontSize:18,fontWeight:800,color:bet>0?C.goldL:C.muted,fontFamily:"'Cinzel',serif"}}>
          Bet: {fmt(bet)}
        </div>
        {stack.length>0&&<>
          <button onClick={undo} style={{padding:"4px 10px",borderRadius:6,fontSize:11,cursor:"pointer",
            background:"transparent",border:`1px solid ${C.border}`,color:C.muted,fontFamily:"inherit"}}>↩ Undo</button>
          <button onClick={clear} style={{padding:"4px 10px",borderRadius:6,fontSize:11,cursor:"pointer",
            background:"transparent",border:`1px solid ${C.border}`,color:C.muted,fontFamily:"inherit"}}>Clear</button>
        </>}
      </div>
      {/* chip trail */}
      {stack.length>0&&<div style={{display:"flex",gap:3,flexWrap:"wrap",justifyContent:"center",marginTop:6}}>
        {stack.map((v,i)=><span key={i} style={{fontSize:9,padding:"2px 6px",borderRadius:10,
          background:`${CHIP_COLORS[v]}30`,color:CHIP_COLORS[v],fontWeight:700}}>${v}</span>)}
      </div>}
    </div>
  )
}

// ─── HOME SCREEN ──────────────────────────────────────────────────────────────
function HomeScreen({onLogin}) {
  const [tab,setTab]=useState("login")
  const [name,setName]=useState("")
  const [pass,setPass]=useState("")
  const [err,setErr]=useState("")

  const submit = () => {
    if(!name.trim()||!pass.trim()){setErr("Fill in all fields.");return;}
    if(name.length<2){setErr("Username too short.");return;}
    if(pass.length<3){setErr("Password too short.");return;}
    const users=getUsers()
    if(tab==="register"){
      if(users[name.toLowerCase()]){setErr("Username taken.");return;}
      const u={displayName:name,password:pass,balance:1000,totalWon:0,gamesPlayed:0,joined:Date.now()}
      users[name.toLowerCase()]=u
      saveUsersLAN(users)
      _origPushActivity(`🎉 ${name} joined Royal Flush!`)
      saveSession({username:name.toLowerCase()})
      onLogin({username:name.toLowerCase(),...u})
    } else {
      const u=users[name.toLowerCase()]
      if(!u||u.password!==pass){setErr("Wrong username or password.");return;}
      saveSession({username:name.toLowerCase()})
      onLogin({username:name.toLowerCase(),...u})
    }
  }

  return (
    <div style={{minHeight:"100vh",background:C.bg,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",overflow:"hidden",position:"relative"}}>
      {["♠","♥","♦","♣","♠","♥","♦"].map((s,i)=>(
        <div key={i} style={{position:"absolute",fontSize:[90,70,110,80,60,100,75][i],color:`${C.gold}05`,
          top:[8,60,5,65,35,80,20][i]+"%",left:[5,72,40,85,15,50,90][i]+"%",
          transform:`rotate(${[-20,15,-8,25,5,-30,12][i]}deg)`,
          animation:`float ${3+i*0.5}s ease-in-out infinite`,animationDelay:`${i*0.35}s`,pointerEvents:"none"}}>{s}</div>
      ))}
      <div style={{position:"relative",zIndex:1,width:"100%",maxWidth:420,padding:"0 20px",animation:"fadeUp 0.6s ease"}}>
        <div style={{textAlign:"center",marginBottom:36}}>
          <div style={{fontFamily:"'Cinzel Decorative',serif",fontSize:30,color:C.gold,letterSpacing:3,animation:"shimmer 3s ease-in-out infinite",lineHeight:1.2}}>♠ Royal<br/>Flush</div>
          <div style={{fontSize:9,letterSpacing:6,color:C.muted,marginTop:8}}>MULTIPLAYER CASINO</div>
          <div style={{width:60,height:1,background:`linear-gradient(90deg,transparent,${C.gold},transparent)`,margin:"12px auto"}}/>
        </div>
        <div style={{background:C.panel,borderRadius:16,overflow:"hidden",border:`1px solid ${C.border}`,boxShadow:`0 8px 60px #00000080`}}>
          <div style={{display:"flex",borderBottom:`1px solid ${C.border}`}}>
            {["login","register"].map(t=>(
              <button key={t} onClick={()=>{setTab(t);setErr("");}} style={{flex:1,padding:"14px",fontFamily:"'Cinzel',serif",fontSize:11,letterSpacing:3,fontWeight:700,textTransform:"uppercase",cursor:"pointer",border:"none",transition:"all 0.2s",background:tab===t?"#1a1308":"transparent",color:tab===t?C.gold:C.muted,borderBottom:tab===t?`2px solid ${C.gold}`:"2px solid transparent"}}>{t==="login"?"Sign In":"Register"}</button>
            ))}
          </div>
          <div style={{padding:28,display:"flex",flexDirection:"column",gap:14}}>
            <div><div style={{fontSize:10,color:C.muted,letterSpacing:2,marginBottom:6}}>USERNAME</div><Inp value={name} onChange={e=>setName(e.target.value)} placeholder="your_name" onKeyDown={e=>e.key==="Enter"&&submit()}/></div>
            <div><div style={{fontSize:10,color:C.muted,letterSpacing:2,marginBottom:6}}>PASSWORD</div><Inp value={pass} onChange={e=>setPass(e.target.value)} placeholder="••••••" type="password" onKeyDown={e=>e.key==="Enter"&&submit()}/></div>
            {err&&<div style={{fontSize:11,color:"#e74c3c",textAlign:"center",background:"#2a0808",padding:"8px",borderRadius:6,animation:"popIn 0.2s ease"}}>{err}</div>}
            {tab==="register"&&<div style={{fontSize:11,color:C.muted,textAlign:"center",lineHeight:1.7}}>New players start with <span style={{color:C.goldL}}>$1,000</span> in chips.</div>}
            <GBtn onClick={submit} full>{tab==="login"?"Enter Casino →":"Create Account →"}</GBtn>
          </div>
        </div>
        <div style={{textAlign:"center",marginTop:16,fontSize:9,color:`${C.gold}25`,letterSpacing:2}}>FOR ENTERTAINMENT ONLY · PLAY RESPONSIBLY</div>
      </div>
    </div>
  )
}

// ─── CRASH CHART ─────────────────────────────────────────────────────────────
function CrashChart({mult,crashed,history}) {
  const ref=useRef(null)
  const pts=useRef([])
  useEffect(()=>{
    if(mult<=1.01&&!crashed) pts.current=[]
    else pts.current=[...pts.current,mult].slice(-100)
    const c=ref.current; if(!c)return
    const ctx=c.getContext("2d"),W=c.width,H=c.height
    const pad={l:40,r:10,t:12,b:22},pw=W-pad.l-pad.r,ph=H-pad.t-pad.b
    ctx.clearRect(0,0,W,H)
    ctx.fillStyle="#08060a"; ctx.fillRect(0,0,W,H)
    const maxM=Math.max(2,mult*1.25)
    ;[1,2,3,5,10,20,50].filter(g=>g<=maxM*1.1).forEach(g=>{
      const y=pad.t+ph-(g-1)/(maxM-1)*ph
      if(y<pad.t||y>pad.t+ph)return
      ctx.setLineDash([3,4]); ctx.strokeStyle="#c9a84c12"; ctx.lineWidth=1
      ctx.beginPath(); ctx.moveTo(pad.l,y); ctx.lineTo(W-pad.r,y); ctx.stroke()
      ctx.setLineDash([]); ctx.fillStyle="#c9a84c55"; ctx.font="9px 'DM Sans'"
      ctx.textAlign="right"; ctx.fillText(fmtM(g),pad.l-3,y+3)
    })
    if(pts.current.length<2){
      ctx.strokeStyle="#c9a84c30"; ctx.lineWidth=2; ctx.beginPath()
      ctx.moveTo(pad.l,pad.t+ph); ctx.lineTo(W-pad.r,pad.t+ph); ctx.stroke(); return
    }
    const data=pts.current.map((v,i)=>({x:pad.l+i/(pts.current.length-1)*pw,y:pad.t+ph-Math.min((v-1)/(maxM-1)*ph,ph)}))
    const grad=ctx.createLinearGradient(0,pad.t,0,pad.t+ph)
    grad.addColorStop(0,crashed?"#b0203050":"#2ecc7150"); grad.addColorStop(1,"transparent")
    ctx.beginPath(); ctx.moveTo(pad.l,pad.t+ph)
    data.forEach(p=>ctx.lineTo(p.x,p.y)); ctx.lineTo(data[data.length-1].x,pad.t+ph)
    ctx.closePath(); ctx.fillStyle=grad; ctx.fill()
    ctx.beginPath(); ctx.strokeStyle=crashed?"#ff4444":C.greenL; ctx.lineWidth=3
    ctx.shadowColor=crashed?"#ff4444":C.greenL; ctx.shadowBlur=8
    data.forEach((p,i)=>i===0?ctx.moveTo(p.x,p.y):ctx.lineTo(p.x,p.y)); ctx.stroke()
    ctx.shadowBlur=0
    const lp=data[data.length-1]
    ctx.beginPath(); ctx.arc(lp.x,lp.y,5,0,Math.PI*2)
    ctx.fillStyle=crashed?"#ff4444":C.greenL; ctx.shadowColor=crashed?"#ff4444":C.greenL; ctx.shadowBlur=14; ctx.fill(); ctx.shadowBlur=0
  })
  return <canvas ref={ref} width={380} height={170} style={{width:"100%",height:"100%",borderRadius:10,display:"block"}}/>
}

// ─── CRASH ROOM ───────────────────────────────────────────────────────────────
const BETTING_DUR=20000, COUNTDOWN_DUR=3000, RESULT_DUR=5000

function CrashRoom({user,roomId,onBack,onBalChange}) {
  const [room,setRoom]=useState(null)
  const [mult,setMult]=useState(1)
  const [betAmt,setBetAmt]=useState(25)
  const [betStack,setBetStack]=useState([])
  const [myBet,setMyBet]=useState(null)
  const [timer,setTimer]=useState(0)
  const [crashed,setCrashed]=useState(false)
  const [copied,setCopied]=useState(false)
  const animRef=useRef(null)

  const isHost = room?.host===user.username

  const skipWait = () => {
    const rooms=getRooms(); const r=rooms[roomId]; if(!r)return
    if(r.phase==="betting"){ r.phase="countdown"; r.phaseStart=Date.now(); }
    else if(r.phase==="countdown"){ r.phaseStart=Date.now()-COUNTDOWN_DUR-1; }
    rooms[roomId]=r; saveRoomsLAN(rooms)
  }

  const syncRoom = useCallback(()=>{
    const rooms=getRooms()
    let r=rooms[roomId]
    if(!r){onBack();return;}
    const now=Date.now()
    if(!r.players) r.players=[]
    if(!r.players.find(p=>p.username===user.username)){
      r.players=[...r.players,{username:user.username,displayName:user.displayName}]
    }
    r.lastSeen=now
    if(r.phase==="betting"&&now-r.phaseStart>BETTING_DUR){ r.phase="countdown";r.phaseStart=now }
    if(r.phase==="countdown"&&now-r.phaseStart>COUNTDOWN_DUR){
      r.phase="running";r.phaseStart=now;r.startTime=now
      if(!r.crashPoint) r.crashPoint=genCrash()
      r.round=(r.round||0)+1; setCrashed(false)
    }
    if(r.phase==="running"&&r.startTime){
      const cm=multAt((now-r.startTime)/1000)
      if(cm>=r.crashPoint){
        r.phase="result";r.phaseStart=now
        r.history=[{cp:r.crashPoint,round:r.round},...(r.history||[])].slice(0,8)
        Object.keys(r.bets||{}).forEach(u=>{ if(!r.bets[u].cashedOut) _origPushActivity(`💥 ${r.bets[u].displayName} lost ${fmt(r.bets[u].amount)}`) })
        setCrashed(true)
      }
    }
    if(r.phase==="result"&&now-r.phaseStart>RESULT_DUR){
      r.phase="betting";r.phaseStart=now;r.bets={};r.startTime=null;r.crashPoint=null
      setCrashed(false);setMyBet(null);setBetAmt(25);setBetStack([])
    }
    rooms[roomId]=r; saveRoomsLAN(rooms); setRoom({...r})
    if(r.bets&&r.bets[user.username]&&!myBet) setMyBet(r.bets[user.username])
    if(r.phase==="betting") setTimer(Math.max(0,Math.ceil((BETTING_DUR-(now-r.phaseStart))/1000)))
    else if(r.phase==="countdown") setTimer(Math.max(0,Math.ceil((COUNTDOWN_DUR-(now-r.phaseStart))/1000)))
  },[roomId,user,myBet,onBack])

  useEffect(()=>{ syncRoom(); const iv=setInterval(syncRoom,600); return()=>clearInterval(iv) },[syncRoom])

  useEffect(()=>{
    const anim=()=>{
      const r=getRooms()[roomId]
      if(r?.phase==="running"&&r?.startTime) setMult(multAt((Date.now()-r.startTime)/1000)<(r.crashPoint||999)?multAt((Date.now()-r.startTime)/1000):r.crashPoint||1)
      else if(r?.phase==="result") setMult(r.crashPoint||1)
      else setMult(1)
      animRef.current=requestAnimationFrame(anim)
    }
    animRef.current=requestAnimationFrame(anim)
    return()=>cancelAnimationFrame(animRef.current)
  },[roomId])

  const placeBet=()=>{
    if(!room||room.phase!=="betting"||myBet||user.balance<betAmt||betAmt<=0)return
    const nb=updateBalance(user.username,-betAmt); if(nb===null)return
    onBalChange(nb)
    const rooms=getRooms(); if(!rooms[roomId])return
    if(!rooms[roomId].bets)rooms[roomId].bets={}
    rooms[roomId].bets[user.username]={amount:betAmt,cashedOut:false,cashoutMult:null,displayName:user.displayName}
    saveRoomsLAN(rooms); setMyBet({amount:betAmt,cashedOut:false,cashoutMult:null})
  }

  const cashOut=()=>{
    if(!room||room.phase!=="running"||!myBet||myBet.cashedOut||crashed)return
    const win=Math.floor(myBet.amount*mult)
    const nb=updateBalance(user.username,win,win-myBet.amount,`Crash: cashed @ ${fmtM(mult)} +${fmt(win-myBet.amount)}`)
    onBalChange(nb)
    const rooms=getRooms()
    if(rooms[roomId]?.bets?.[user.username]){
      rooms[roomId].bets[user.username].cashedOut=true
      rooms[roomId].bets[user.username].cashoutMult=parseFloat(mult.toFixed(2))
      saveRoomsLAN(rooms)
    }
    _origPushActivity(`💰 ${user.displayName} cashed @ ${fmtM(mult)} +${fmt(win-myBet.amount)}`)
    setMyBet(b=>({...b,cashedOut:true,cashoutMult:mult}))
  }

  const leave=()=>{
    const rooms=getRooms()
    if(rooms[roomId]) rooms[roomId].players=(rooms[roomId].players||[]).filter(p=>p.username!==user.username)
    saveRoomsLAN(rooms); onBack()
  }

  const copyCode=()=>{ if(room?.code)try{navigator.clipboard.writeText(room.code)}catch{}; setCopied(true); setTimeout(()=>setCopied(false),2000) }

  if(!room) return <div style={{minHeight:"100vh",background:C.bg,display:"flex",alignItems:"center",justifyContent:"center"}}><div style={{width:34,height:34,border:`3px solid ${C.gold}30`,borderTop:`3px solid ${C.gold}`,borderRadius:"50%",animation:"spin 1s linear infinite"}}/></div>

  const phase=room.phase||"betting"
  const bets=room.bets||{}
  const history=room.history||[]
  const myB=bets[user.username]
  const multCol=crashed?"#ff4444":mult>=10?C.goldL:C.greenL
  const canBet=phase==="betting"&&!myB&&user.balance>=betAmt&&betAmt>0
  const canCash=phase==="running"&&myB&&!myB.cashedOut&&!crashed

  return (
    <div style={{minHeight:"100vh",background:C.bg,color:C.text,display:"flex",flexDirection:"column"}}>
      {/* Header */}
      <div style={{borderBottom:`1px solid ${C.border}`,background:"#0a080090",padding:"10px 20px",display:"flex",alignItems:"center",justifyContent:"space-between",backdropFilter:"blur(12px)",position:"sticky",top:0,zIndex:50}}>
        <div style={{display:"flex",gap:8,alignItems:"center"}}>
          <button onClick={leave} style={{background:"transparent",border:`1px solid ${C.border}`,color:C.gold,borderRadius:8,padding:"6px 12px",cursor:"pointer",fontSize:12,fontFamily:"inherit"}}>← Leave</button>
          <span style={{fontFamily:"'Cinzel',serif",fontSize:13,color:C.gold}}>{room.type==="private"?"🔒":"🌍"} {room.name?.slice(0,16)}</span>
          {room.code&&<button onClick={copyCode} style={{fontSize:10,padding:"3px 8px",borderRadius:5,background:`${C.gold}15`,border:`1px solid ${C.gold}40`,color:C.gold,cursor:"pointer",fontFamily:"inherit",letterSpacing:1}}>{copied?"✓ Copied":room.code}</button>}
        </div>
        <div style={{display:"flex",gap:8,alignItems:"center"}}>
          {isHost&&(phase==="betting"||phase==="countdown")&&(
            <button onClick={skipWait} style={{fontSize:10,padding:"5px 12px",borderRadius:8,background:"#1a2a1a",border:`1px solid ${C.green}60`,color:C.greenL,cursor:"pointer",fontFamily:"inherit",fontWeight:700}}>⏭ Skip Wait</button>
          )}
          <div style={{padding:"6px 14px",borderRadius:20,background:"#1a1308",border:`1px solid ${C.gold}40`,fontSize:13,fontWeight:700,color:user.balance<50?C.red:C.goldL}}>💰 {fmt(user.balance)}</div>
        </div>
      </div>

      <div style={{maxWidth:800,margin:"0 auto",padding:"16px",width:"100%"}}>
        {/* Chart */}
        <div style={{background:"#08060a",border:`1px solid ${C.border}`,borderRadius:14,overflow:"hidden",marginBottom:12}}>
          <div style={{height:170}}><CrashChart mult={mult} crashed={crashed} history={history}/></div>
          {/* Mult display */}
          <div style={{textAlign:"center",padding:"10px 0 14px"}}>
            {phase==="betting"&&<><div style={{fontSize:10,color:C.muted,letterSpacing:3}}>BETTING OPEN</div><div style={{fontFamily:"'Cinzel',serif",fontSize:40,fontWeight:900,color:C.gold}}>{timer}s</div></>}
            {phase==="countdown"&&<><div style={{fontSize:10,color:C.gold,letterSpacing:3}}>LAUNCHING IN</div><div style={{fontFamily:"'Cinzel',serif",fontSize:54,fontWeight:900,color:C.goldL,textShadow:`0 0 40px ${C.gold}`,animation:"countdown 1s ease infinite"}}>{timer}</div></>}
            {(phase==="running"||phase==="result")&&<div style={{animation:crashed?"crashShake 0.4s ease":"none"}}>
              <div style={{fontFamily:"'Cinzel',serif",fontSize:52,fontWeight:900,color:multCol,textShadow:`0 0 30px ${multCol}`,transition:"color 0.1s"}}>{fmtM(mult)}</div>
              {crashed&&<div style={{fontSize:13,color:"#ff4444",letterSpacing:3,fontWeight:700}}>💥 CRASHED @ {fmtM(room.crashPoint||mult)}</div>}
              {!crashed&&myB&&!myB.cashedOut&&<div style={{fontSize:12,color:C.greenL}}>Win: {fmt(Math.floor((myB.amount||0)*mult))}</div>}
              {myB?.cashedOut&&<div style={{fontSize:12,color:C.goldL,animation:"popIn 0.3s ease"}}>✓ Cashed @ {fmtM(myB.cashoutMult)}</div>}
            </div>}
          </div>
        </div>

        {/* Bet controls */}
        <div style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:12,padding:"14px",marginBottom:12}}>
          {phase==="betting"&&!myB&&<>
            <ChipPad bet={betAmt} setBet={setBetAmt} stack={betStack} setStack={setBetStack} maxBet={user.balance}/>
            <div style={{marginTop:12}}><GBtn onClick={placeBet} disabled={!canBet} full pulse={canBet}>🎲 Place Bet {betAmt>0?fmt(betAmt):""}</GBtn></div>
          </>}
          {phase==="betting"&&myB&&<div style={{textAlign:"center",padding:"10px",fontSize:13,color:C.goldL,background:"#1a2a1a",border:`1px solid ${C.green}40`,borderRadius:8}}>✓ Bet placed: {fmt(myB.amount)} — waiting for launch…</div>}
          {phase==="running"&&canCash&&<GBtn onClick={cashOut} full pulse style={{background:`linear-gradient(135deg,${C.greenL},#1a8a40)`,color:"#000",boxShadow:"0 4px 20px #27ae6070"}}>🚀 Cash Out {fmt(Math.floor((myB?.amount||0)*mult))}</GBtn>}
          {phase==="running"&&!myB&&<div style={{textAlign:"center",color:C.muted,fontSize:12,padding:"10px"}}>Bet next round</div>}
          {(phase==="countdown"||phase==="result")&&<div style={{textAlign:"center",color:C.muted,fontSize:12,padding:"10px"}}>{phase==="countdown"?"Get ready…":"Next round soon…"}</div>}
        </div>

        {/* History */}
        {history.length>0&&<div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:12}}>
          {history.map((h,i)=><div key={i} style={{padding:"3px 10px",borderRadius:6,fontSize:11,fontWeight:700,
            background:h.cp<2?"#2a0808":h.cp<5?"#1a1a08":"#0a1a0a",
            color:h.cp<2?"#ff4444":h.cp<5?C.gold:C.greenL}}>{fmtM(h.cp)}</div>)}
        </div>}

        {/* Bets table */}
        <div style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:12,overflow:"hidden"}}>
          <div style={{padding:"8px 14px",borderBottom:`1px solid ${C.border}`,fontSize:9,letterSpacing:3,color:C.muted}}>BETS ({Object.keys(bets).length}) · {(room.players||[]).length} IN ROOM</div>
          {Object.keys(bets).length===0&&<div style={{padding:14,textAlign:"center",fontSize:11,color:C.muted}}>No bets yet</div>}
          {Object.entries(bets).map(([uname,b])=>{
            const isMe=uname===user.username
            const cashWin=b.cashedOut?Math.floor(b.amount*b.cashoutMult):0
            const lost=!b.cashedOut&&phase==="result"
            return <div key={uname} style={{padding:"8px 14px",borderBottom:`1px solid ${C.border}`,background:isMe?"#1a1308":"transparent"}}>
              <div style={{display:"flex",justifyContent:"space-between"}}>
                <div style={{fontSize:12,fontWeight:700,color:isMe?C.goldL:C.text}}>{b.displayName}</div>
                <div style={{fontSize:11,color:C.muted}}>{fmt(b.amount)}</div>
              </div>
              {b.cashedOut&&<div style={{fontSize:10,color:C.greenL}}>✓ {fmtM(b.cashoutMult)} +{fmt(cashWin-b.amount)}</div>}
              {lost&&<div style={{fontSize:10,color:"#ff4444"}}>💥 Lost</div>}
              {!b.cashedOut&&!lost&&phase==="running"&&<div style={{fontSize:10,color:C.gold}}>{fmtM(mult)} → {fmt(Math.floor(b.amount*mult))}</div>}
            </div>
          })}
        </div>
      </div>
    </div>
  )
}

// ─── ROOM BROWSER (Crash) ─────────────────────────────────────────────────────
function pruneRooms() {
  const rooms=getRooms(),now=Date.now(),changed=[]
  Object.keys(rooms).forEach(id=>{if(now-(rooms[id].lastSeen||0)>7200000)changed.push(id)})
  if(changed.length){changed.forEach(id=>delete rooms[id]);saveRoomsLAN(rooms)}
}

function RoomBrowser({user,onJoin,onBack}) {
  const [tab,setTab]=useState("public")
  const [rooms,setRooms]=useState({})
  const [roomName,setRoomName]=useState(`${user.displayName}'s Room`)
  const [joinCode,setJoinCode]=useState("")
  const [err,setErr]=useState("")

  useEffect(()=>{ const load=()=>{pruneRooms();setRooms(getRooms())}; load(); const iv=setInterval(load,1500); return()=>clearInterval(iv) },[])

  const create=(type)=>{
    const id=randId(8),code=type==="private"?randId(6):null
    const r={id,code,type,name:roomName||`${user.displayName}'s Room`,host:user.username,
      players:[{username:user.username,displayName:user.displayName}],
      phase:"betting",phaseStart:Date.now(),bets:{},history:[],round:0,lastSeen:Date.now()}
    const rooms=getRooms(); rooms[id]=r; saveRoomsLAN(rooms)
    _origPushActivity(`🎲 ${user.displayName} created ${type} room`); onJoin(id)
  }

  const joinByCode=()=>{
    if(!joinCode.trim()){setErr("Enter a code.");return}
    const found=Object.values(getRooms()).find(r=>r.code?.toUpperCase()===joinCode.toUpperCase().trim())
    if(!found){setErr("Invalid code.");return}
    onJoin(found.id)
  }

  const pub=Object.values(rooms).filter(r=>r.type==="public")

  return (
    <div style={{minHeight:"100vh",background:C.bg,color:C.text}}>
      <div style={{borderBottom:`1px solid ${C.border}`,background:"#0a080090",padding:"12px 20px",display:"flex",alignItems:"center",justifyContent:"space-between",backdropFilter:"blur(12px)",position:"sticky",top:0,zIndex:50}}>
        <div style={{display:"flex",gap:10,alignItems:"center"}}>
          <button onClick={onBack} style={{background:"transparent",border:`1px solid ${C.border}`,color:C.gold,borderRadius:8,padding:"6px 12px",cursor:"pointer",fontSize:12,fontFamily:"inherit"}}>← Back</button>
          <span style={{fontFamily:"'Cinzel',serif",fontSize:14,color:C.gold}}>💥 Crash Rooms</span>
        </div>
        <div style={{padding:"6px 14px",borderRadius:20,background:"#1a1308",border:`1px solid ${C.gold}40`,fontSize:13,fontWeight:700,color:C.goldL}}>💰 {fmt(user.balance)}</div>
      </div>
      <div style={{display:"flex",borderBottom:`1px solid ${C.border}`,background:"#08060090"}}>
        {[{id:"public",l:"🌍 Public"},{id:"private",l:"🔒 Private"},{id:"join",l:"🎟 Join"}].map(t=><button key={t.id} onClick={()=>{setTab(t.id);setErr("")}} style={{padding:"12px 20px",fontSize:11,fontWeight:700,letterSpacing:1,cursor:"pointer",border:"none",background:"transparent",color:tab===t.id?C.goldL:C.muted,borderBottom:tab===t.id?`2px solid ${C.gold}`:"2px solid transparent",fontFamily:"inherit",textTransform:"uppercase"}}>{t.l}</button>)}
      </div>
      <div style={{maxWidth:640,margin:"0 auto",padding:"20px 16px"}}>
        {err&&<div style={{padding:"10px 14px",borderRadius:8,background:"#2a0808",border:"1px solid #c0392b30",color:"#e74c3c",fontSize:12,marginBottom:14}}>{err}</div>}
        {tab==="public"&&<>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
            <span style={{fontSize:11,color:C.muted,letterSpacing:2}}>{pub.length} OPEN ROOMS</span>
            <GBtn sm onClick={()=>create("public")}>+ New Room</GBtn>
          </div>
          {pub.length===0&&<div style={{textAlign:"center",padding:"40px 20px",color:C.muted}}><div style={{fontSize:48,marginBottom:10}}>🎲</div><div style={{fontSize:13,marginBottom:18}}>No public rooms yet!</div><GBtn onClick={()=>create("public")}>Create Room</GBtn></div>}
          {pub.map(r=><button key={r.id} onClick={()=>onJoin(r.id)} className="hover-card" style={{width:"100%",background:C.panel,border:`1px solid ${C.border}`,borderRadius:12,padding:"14px 18px",marginBottom:10,display:"flex",alignItems:"center",justifyContent:"space-between",cursor:"pointer",color:C.text,textAlign:"left"}}>
            <div><div style={{fontSize:14,fontWeight:700,color:C.goldL,marginBottom:4}}>{r.name}</div><div style={{display:"flex",gap:8,alignItems:"center"}}><Tag color={r.phase==="running"?C.greenL:r.phase==="betting"?C.gold:C.muted}>{r.phase==="running"?"🔴 LIVE":r.phase==="betting"?"🟡 BETTING":"⚪"}</Tag><span style={{fontSize:11,color:C.muted}}>{(r.players||[]).length}p · R{r.round||0}</span></div></div>
            <div style={{color:C.gold,fontSize:22}}>›</div>
          </button>)}
        </>}
        {tab==="private"&&<div style={{maxWidth:400}}>
          <div style={{fontFamily:"'Cinzel',serif",fontSize:13,color:C.gold,marginBottom:6}}>CREATE PRIVATE PARTY</div>
          <div style={{fontSize:13,color:C.muted,marginBottom:16,lineHeight:1.6}}>Only people with your 6-char code can join.</div>
          <div style={{marginBottom:14}}><div style={{fontSize:10,color:C.muted,letterSpacing:2,marginBottom:6}}>ROOM NAME</div><Inp value={roomName} onChange={e=>setRoomName(e.target.value)} placeholder="My Room"/></div>
          <GBtn onClick={()=>create("private")} full>🔒 Create Private Room</GBtn>
          <div style={{marginTop:12,padding:"12px",borderRadius:10,background:"#1a1000",border:`1px solid ${C.gold}20`,fontSize:12,color:C.muted,lineHeight:1.7}}>💡 After creating, tap the code in the top bar to copy it.</div>
        </div>}
        {tab==="join"&&<div style={{maxWidth:400}}>
          <div style={{fontFamily:"'Cinzel',serif",fontSize:13,color:C.gold,marginBottom:6}}>JOIN WITH CODE</div>
          <div style={{marginBottom:14}}><div style={{fontSize:10,color:C.muted,letterSpacing:2,marginBottom:6}}>6-CHAR CODE</div><Inp value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase())} placeholder="ABC123" onKeyDown={e=>e.key==="Enter"&&joinByCode()} style={{letterSpacing:8,fontSize:22,textAlign:"center",fontWeight:700}}/></div>
          <GBtn onClick={joinByCode} disabled={!joinCode.trim()} full>🎟 Join Room</GBtn>
        </div>}
      </div>
    </div>
  )
}

// ─── GAME CONSTANTS ───────────────────────────────────────────────────────────
const SLOTS=["🍒","🍋","🍊","⭐","💎","7️⃣","🔔","🍀"]
const SPAYS={"💎💎💎":500,"7️⃣7️⃣7️⃣":200,"⭐⭐⭐":100,"🍀🍀🍀":75,"🔔🔔🔔":50,"🍊🍊🍊":25,"🍋🍋🍋":15,"🍒🍒🍒":10,"💎💎":5,"7️⃣7️⃣":4,"⭐⭐":3,"🍒🍒":2}
const RED_NUMS=[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]
const WHEEL=[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26]
const nCol=n=>n===0?"#1a7a1a":RED_NUMS.includes(n)?"#8b1a1a":"#1c1c1c"
const SUITS=["♠","♥","♦","♣"],RANKS=["A","2","3","4","5","6","7","8","9","10","J","Q","K"]
const mkDeck=()=>SUITS.flatMap(s=>RANKS.map(r=>({s,r,v:r==="A"?11:isNaN(r)?10:+r})))
const shuf=d=>[...d].sort(()=>Math.random()-.5)
const hv=h=>{let v=h.reduce((a,c)=>a+c.v,0),a=h.filter(c=>c.r==="A").length;while(v>21&&a>0){v-=10;a--}return v}

// ─── SOLO PARTY SYSTEM ────────────────────────────────────────────────────────
function pruneSoloRooms() {
  const rooms=getSoloRooms(),now=Date.now()
  let changed=false
  Object.keys(rooms).forEach(id=>{if(now-(rooms[id].lastSeen||0)>7200000){delete rooms[id];changed=true}})
  if(changed) saveSoloRoomsLAN(rooms)
}

function SoloPartyPanel({roomId,user,game}) {
  const [room,setRoom]=useState(null)
  useEffect(()=>{
    const load=()=>{
      const rooms=getSoloRooms(); const r=rooms[roomId]; if(!r)return
      // update lastSeen and current game
      r.lastSeen=Date.now()
      if(game){ r.memberGames=r.memberGames||{}; r.memberGames[user.username]=game }
      rooms[roomId]=r; saveSoloRoomsLAN(rooms); setRoom({...r})
    }
    load(); const iv=setInterval(load,1500); return()=>clearInterval(iv)
  },[roomId,user,game])

  if(!room) return null
  const members=room.members||[]
  const results=room.results||{}

  return (
    <div style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:12,overflow:"hidden",marginBottom:12}}>
      <div style={{padding:"8px 14px",borderBottom:`1px solid ${C.border}`,display:"flex",alignItems:"center",gap:6}}>
        <div style={{width:6,height:6,borderRadius:"50%",background:C.greenL,boxShadow:`0 0 5px ${C.greenL}`}}/>
        <span style={{fontSize:9,letterSpacing:3,color:C.muted}}>PARTY · {room.code}</span>
        <span style={{fontSize:9,color:C.muted,marginLeft:"auto"}}>{members.length} players</span>
      </div>
      <div style={{maxHeight:140,overflowY:"auto"}}>
        {members.map(m=>{
          const r=results[m.username]
          return <div key={m.username} style={{padding:"6px 14px",borderBottom:`1px solid ${C.border}`,display:"flex",alignItems:"center",gap:8}}>
            <div style={{flex:1,fontSize:12,color:m.username===user.username?C.goldL:C.text}}>{m.displayName}{m.username===user.username?" (you)":""}</div>
            {r&&<div style={{fontSize:11,color:r.delta>0?C.greenL:C.muted}}>{r.delta>0?`+${fmt(r.delta)}`:`-${fmt(Math.abs(r.delta))}`}</div>}
          </div>
        })}
      </div>
    </div>
  )
}

function SoloPartyBrowser({user,onJoin,onBack}) {
  const [tab,setTab]=useState("create")
  const [roomName,setRoomName]=useState(`${user.displayName}'s Party`)
  const [joinCode,setJoinCode]=useState("")
  const [err,setErr]=useState("")

  const create=()=>{
    const id=randId(8),code=randId(6)
    const r={id,code,name:roomName||`${user.displayName}'s Party`,
      host:user.username,members:[{username:user.username,displayName:user.displayName}],
      results:{},lastSeen:Date.now()}
    const rooms=getSoloRooms(); rooms[id]=r; saveSoloRoomsLAN(rooms)
    _origPushActivity(`🎮 ${user.displayName} created a party`); onJoin(id,code)
  }

  const join=()=>{
    if(!joinCode.trim()){setErr("Enter a code.");return}
    const found=Object.values(getSoloRooms()).find(r=>r.code?.toUpperCase()===joinCode.toUpperCase().trim())
    if(!found){setErr("Party not found.");return}
    // add self
    const rooms=getSoloRooms()
    if(!rooms[found.id].members.find(m=>m.username===user.username)){
      rooms[found.id].members=[...rooms[found.id].members,{username:user.username,displayName:user.displayName}]
      saveSoloRoomsLAN(rooms)
    }
    onJoin(found.id,found.code)
  }

  return (
    <div style={{minHeight:"100vh",background:C.bg,color:C.text}}>
      <div style={{borderBottom:`1px solid ${C.border}`,background:"#0a080090",padding:"12px 20px",display:"flex",alignItems:"center",gap:12,backdropFilter:"blur(12px)",position:"sticky",top:0,zIndex:50}}>
        <button onClick={onBack} style={{background:"transparent",border:`1px solid ${C.border}`,color:C.gold,borderRadius:8,padding:"6px 12px",cursor:"pointer",fontSize:12,fontFamily:"inherit"}}>← Back</button>
        <span style={{fontFamily:"'Cinzel',serif",fontSize:14,color:C.gold}}>🎮 Solo Party</span>
      </div>
      <div style={{maxWidth:480,margin:"0 auto",padding:"24px 16px"}}>
        <div style={{display:"flex",borderBottom:`1px solid ${C.border}`,marginBottom:20}}>
          {[{id:"create",l:"Create Party"},{id:"join",l:"Join Party"}].map(t=><button key={t.id} onClick={()=>{setTab(t.id);setErr("")}} style={{flex:1,padding:"12px",fontSize:11,fontWeight:700,cursor:"pointer",border:"none",background:"transparent",color:tab===t.id?C.goldL:C.muted,borderBottom:tab===t.id?`2px solid ${C.gold}`:"2px solid transparent",fontFamily:"inherit",textTransform:"uppercase"}}>{t.l}</button>)}
        </div>
        {err&&<div style={{padding:"10px",borderRadius:8,background:"#2a0808",color:"#e74c3c",fontSize:12,marginBottom:14}}>{err}</div>}
        {tab==="create"&&<>
          <div style={{fontSize:13,color:C.muted,marginBottom:16,lineHeight:1.7}}>Create a party — share the code with friends so they can join and play alongside you in any solo game.</div>
          <div style={{marginBottom:14}}><div style={{fontSize:10,color:C.muted,letterSpacing:2,marginBottom:6}}>PARTY NAME</div><Inp value={roomName} onChange={e=>setRoomName(e.target.value)} placeholder="My Party"/></div>
          <GBtn onClick={create} full pulse>🎮 Create Party</GBtn>
        </>}
        {tab==="join"&&<>
          <div style={{fontSize:13,color:C.muted,marginBottom:16}}>Enter the code from your friend to join their party.</div>
          <div style={{marginBottom:14}}><div style={{fontSize:10,color:C.muted,letterSpacing:2,marginBottom:6}}>PARTY CODE</div><Inp value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase())} placeholder="ABC123" onKeyDown={e=>e.key==="Enter"&&join()} style={{letterSpacing:8,fontSize:22,textAlign:"center",fontWeight:700}}/></div>
          <GBtn onClick={join} disabled={!joinCode.trim()} full>🎟 Join Party</GBtn>
        </>}
      </div>
    </div>
  )
}

// ─── SLOTS ────────────────────────────────────────────────────────────────────
function SlotsGame({user,onWin,partyId}) {
  const [reels,setReels]=useState([["🍒","🍋","🍊"],["⭐","💎","7️⃣"],["🔔","🍀","🍒"]])
  const [spinning,setSpinning]=useState(false)
  const [bet,setBet]=useState(10),[betStack,setBetStack]=useState([])
  const [res,setRes]=useState(null)
  const spin=()=>{
    if(spinning||user.balance<bet||bet<=0)return
    onWin(-bet);setRes(null);setSpinning(true)
    const fr=reels.map(()=>Array.from({length:3},()=>SLOTS[Math.floor(Math.random()*SLOTS.length)]))
    const r=Math.random()
    if(r<0.12){const s=SLOTS[Math.floor(Math.random()*SLOTS.length)];fr[0][1]=s;fr[1][1]=s;fr[2][1]=s}
    else if(r<0.28){const s=SLOTS[Math.floor(Math.random()*SLOTS.length)];fr[0][1]=s;fr[1][1]=s}
    const mid=[fr[0][1],fr[1][1],fr[2][1]],pay=SPAYS[mid.join("")]||SPAYS[mid[0]+mid[1]]||0
    let dl=0
    fr.forEach((reel,i)=>{dl+=500+i*300;setTimeout(()=>{setReels(p=>{const n=[...p];n[i]=reel;return n});if(i===2)setTimeout(()=>{setSpinning(false);if(pay>0){const w=bet*pay;onWin(w,`Slots: Won ${fmt(w)}`);setRes({win:true,msg:`+${fmt(w)}`,sub:pay>=100?"JACKPOT!! 🎉":"WIN!"})}else setRes({win:false,msg:"No match",sub:"Try again"})},200)},dl)})
    setBetStack([]);setBet(0)
  }
  return(<div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:14,paddingTop:8}}>
    <div style={{background:"#1a0d00",border:`1px solid ${C.gold}40`,borderRadius:16,padding:"20px 28px",display:"flex",gap:4,boxShadow:`0 0 40px ${C.gold}15`}}>
      {reels.map((reel,ri)=><div key={ri} style={{width:72,height:96,overflow:"hidden",borderRadius:8,background:"#0d0800",border:`1px solid ${C.gold}30`,display:"flex",flexDirection:"column"}}>
        {reel.map((sym,si)=><div key={si} style={{height:32,display:"flex",alignItems:"center",justifyContent:"center",fontSize:22,background:si===1?"#ffffff08":"transparent",filter:si===1?"none":"brightness(0.4)"}}>{sym}</div>)}
      </div>)}
    </div>
    <div style={{fontSize:9,color:`${C.gold}50`,letterSpacing:3}}>── PAY LINE ──</div>
    {res&&<div style={{textAlign:"center",animation:"popIn 0.3s ease"}}><div style={{fontSize:20,fontWeight:700,color:res.win?C.goldL:"#ffffff40",textShadow:res.win?`0 0 20px ${C.gold}`:"none"}}>{res.msg}</div><div style={{fontSize:11,color:res.win?C.gold:"#ffffff30",letterSpacing:2}}>{res.sub}</div></div>}
    <ChipPad bet={bet} setBet={setBet} stack={betStack} setStack={setBetStack} maxBet={user.balance}/>
    <GBtn onClick={spin} disabled={spinning||user.balance<bet||bet<=0}>{spinning?"▪▪▪":"🎰 SPIN"}</GBtn>
  </div>)
}

// ─── ROULETTE ─────────────────────────────────────────────────────────────────
function RouletteGame({user,onWin}) {
  const [spinning,setSpinning]=useState(false),[res,setRes]=useState(null),[bets,setBets]=useState({})
  const [chipVal,setChipVal]=useState(10),[chipStack,setChipStack]=useState([])
  const [wa,setWa]=useState(0)
  const ar=useRef(0),animR=useRef(null)
  const total=Object.values(bets).reduce((a,b)=>a+b,0)
  const place=k=>{if(user.balance-total<chipVal||chipVal<=0)return;setBets(b=>({...b,[k]:(b[k]||0)+chipVal}));setChipStack(s=>[...s,{k,v:chipVal}])}
  const clear=()=>{setBets({});setRes(null);setChipStack([])}
  const undoLast=()=>{
    if(!chipStack.length)return
    const last=chipStack[chipStack.length-1]
    setBets(b=>{const n={...b};n[last.k]=(n[last.k]||0)-last.v;if(n[last.k]<=0)delete n[last.k];return n})
    setChipStack(s=>s.slice(0,-1))
  }
  const doSpin=()=>{
    if(spinning||total===0)return
    onWin(-total);setSpinning(true);setRes(null)
    const wn=WHEEL[Math.floor(Math.random()*WHEEL.length)],wi=WHEEL.indexOf(wn)
    const ta=ar.current+1440+(270-wi*(360/WHEEL.length)-ar.current%360)
    const dur=4200,st=performance.now(),sa=ar.current
    const anim=now=>{
      const t=Math.min((now-st)/dur,1),ease=1-Math.pow(1-t,4),cur=sa+(ta-sa)*ease
      ar.current=cur;setWa(cur)
      if(t<1){animR.current=requestAnimationFrame(anim)}
      else{
        setSpinning(false);ar.current=ta%360
        const isR=RED_NUMS.includes(wn),isE=wn>0&&wn%2===0,isL=wn>=1&&wn<=18
        let win=0
        Object.entries(bets).forEach(([k,a])=>{
          if(k===`n-${wn}`)win+=a*36;else if(k==="red"&&isR)win+=a*2;else if(k==="blk"&&!isR&&wn>0)win+=a*2;else if(k==="evn"&&isE)win+=a*2;else if(k==="odd"&&!isE&&wn>0)win+=a*2;else if(k==="low"&&isL)win+=a*2;else if(k==="hi"&&wn>=19)win+=a*2;else if(k==="d1"&&wn>=1&&wn<=12)win+=a*3;else if(k==="d2"&&wn>=13&&wn<=24)win+=a*3;else if(k==="d3"&&wn>=25&&wn<=36)win+=a*3
        })
        if(win>0)onWin(win,`Roulette: ${wn} +${fmt(win)}`);else onWin(0,`Roulette: ${wn} -${fmt(total)}`)
        setRes({n:wn,col:nCol(wn),won:win,lost:total});setBets({});setChipStack([])
      }
    }
    animR.current=requestAnimationFrame(anim)
  }
  const wr=88,cx=98,cy=98
  const BB=({k,l,bg})=><button onClick={()=>place(k)} style={{padding:"7px 4px",borderRadius:6,fontSize:10,cursor:"pointer",background:bg||"#1a1200",color:bets[k]?C.goldL:C.gold,border:`1px solid ${bets[k]?C.gold:`${C.gold}30`}`,fontFamily:"inherit",fontWeight:700,position:"relative"}}>{l}{bets[k]&&<span style={{position:"absolute",top:-6,right:-4,background:C.gold,color:"#000",borderRadius:10,fontSize:7,padding:"1px 4px"}}>{fmt(bets[k])}</span>}</button>
  return(<div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:14,paddingTop:8}}>
    <div style={{position:"relative",width:196,height:196}}>
      <svg width={196} height={196} style={{filter:`drop-shadow(0 0 20px ${C.gold}20)`}}>
        <g transform={`rotate(${wa},${cx},${cy})`}>
          {WHEEL.map((num,i)=>{const deg=360/WHEEL.length,sa=(i*deg-deg/2)*Math.PI/180,ea=((i+1)*deg-deg/2)*Math.PI/180,x1=cx+wr*Math.cos(sa),y1=cy+wr*Math.sin(sa),x2=cx+wr*Math.cos(ea),y2=cy+wr*Math.sin(ea),tx=cx+(wr*.72)*Math.cos((sa+ea)/2),ty=cy+(wr*.72)*Math.sin((sa+ea)/2);return<g key={i}><path d={`M${cx},${cy} L${x1},${y1} A${wr},${wr} 0 0,1 ${x2},${y2} Z`} fill={nCol(num)} stroke={C.gold} strokeWidth={0.4}/><text x={tx} y={ty} textAnchor="middle" dominantBaseline="middle" fontSize={5.5} fill={C.goldL} fontWeight="700" transform={`rotate(${(i+.5)*deg+90},${tx},${ty})`}>{num}</text></g>})}
        </g>
        <circle cx={cx} cy={cy} r={13} fill="#1a1000" stroke={C.gold} strokeWidth={2}/>
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" fontSize={9} fill={C.gold}>◈</text>
        <polygon points={`${cx},${cy-wr-7} ${cx-5},${cy-wr+2} ${cx+5},${cy-wr+2}`} fill={C.goldL}/>
      </svg>
    </div>
    {res&&<div style={{textAlign:"center",animation:"popIn 0.4s ease"}}><div style={{display:"inline-flex",alignItems:"center",gap:8,padding:"5px 18px",borderRadius:20,background:res.col,border:`1px solid ${C.gold}40`}}><span style={{fontSize:17,fontWeight:700,color:"#fff"}}>{res.n}</span></div><div style={{marginTop:4,fontSize:13,fontWeight:700,color:res.won>0?C.goldL:"#ffffff50"}}>{res.won>0?`+${fmt(res.won)}`:`-${fmt(res.lost)}`}</div></div>}
    <div style={{width:"100%",maxWidth:340}}>
      {/* Chip selector for roulette — pick chip value then click board squares */}
      <div style={{marginBottom:8}}>
        <div style={{fontSize:9,color:C.muted,letterSpacing:2,marginBottom:6,textAlign:"center"}}>CHIP VALUE (click board to place)</div>
        <div style={{display:"flex",gap:5,flexWrap:"wrap",justifyContent:"center"}}>
          {[1,5,10,25,50,100,250,500].map(v=><button key={v} className="chip-btn" onClick={()=>setChipVal(v)}
            style={{width:40,height:40,borderRadius:"50%",border:`2px solid ${CHIP_COLORS[v]}`,
              background:chipVal===v?`${CHIP_COLORS[v]}60`:`${CHIP_COLORS[v]}20`,
              color:CHIP_COLORS[v],fontSize:9,fontWeight:800,cursor:"pointer",fontFamily:"inherit"}}>
            {v>=500?"500":v>=250?"250":v>=100?"100":v>=50?"50":v>=25?"25":v>=10?"10":v>=5?"5":"1"}
          </button>)}
        </div>
        <div style={{textAlign:"center",marginTop:6,fontSize:12,color:total>0?C.goldL:C.muted}}>Total: {fmt(total)}{chipStack.length>0&&<button onClick={undoLast} style={{marginLeft:8,fontSize:10,padding:"2px 8px",borderRadius:6,cursor:"pointer",background:"transparent",border:`1px solid ${C.border}`,color:C.muted,fontFamily:"inherit"}}>↩</button>}{total>0&&<button onClick={clear} style={{marginLeft:6,fontSize:10,padding:"2px 8px",borderRadius:6,cursor:"pointer",background:"transparent",border:`1px solid ${C.border}`,color:C.muted,fontFamily:"inherit"}}>Clear</button>}</div>
      </div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:4,marginBottom:4}}><BB k="low" l="1-18"/><BB k="evn" l="EVEN"/><BB k="red" l="RED" bg={C.red}/><BB k="blk" l="BLK" bg="#222"/><BB k="odd" l="ODD"/><BB k="hi" l="19-36"/></div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:4,marginBottom:4}}><BB k="d1" l="1ST 12"/><BB k="d2" l="2ND 12"/><BB k="d3" l="3RD 12"/></div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(13,1fr)",gap:2}}>{[0,...Array.from({length:36},(_,i)=>i+1)].map(n=><button key={n} onClick={()=>place(`n-${n}`)} style={{aspectRatio:"1",borderRadius:3,fontSize:7,cursor:"pointer",background:nCol(n),color:"#fff",border:bets[`n-${n}`]?`1px solid ${C.goldL}`:"1px solid transparent",fontFamily:"inherit",fontWeight:700,padding:0}}>{n}</button>)}</div>
    </div>
    <div style={{display:"flex",gap:8}}><GBtn sm outline onClick={clear} disabled={total===0||spinning}>Clear</GBtn><GBtn onClick={doSpin} disabled={spinning||total===0}>{spinning?"Spinning…":"🎡 Spin"}</GBtn></div>
  </div>)
}

// ─── BLACKJACK ────────────────────────────────────────────────────────────────
function CardEl({card,hidden}){const isR=card.s==="♥"||card.s==="♦";return<div style={{width:44,height:64,borderRadius:6,background:hidden?"#1a3a1a":"#f5e6c8",border:`1px solid ${hidden?"#2a5a2a":C.gold}`,display:"flex",flexDirection:"column",justifyContent:"space-between",padding:4,fontSize:13,fontWeight:700,color:hidden?"transparent":isR?C.red:"#111",boxShadow:"0 2px 8px #00000060",flexShrink:0}}>{!hidden&&<><div>{card.r}</div><div style={{textAlign:"center",fontSize:16}}>{card.s}</div><div style={{textAlign:"right",transform:"rotate(180deg)"}}>{card.r}</div></>}{hidden&&<div style={{textAlign:"center",marginTop:16,fontSize:20}}>🂠</div>}</div>}

function BlackjackGame({user,onWin}){
  const [deck,setDeck]=useState([]),[player,setPlayer]=useState([]),[dealer,setDealer]=useState([]),[phase,setPhase]=useState("bet"),[bet,setBet]=useState(0),[betStack,setBetStack]=useState([]),[msg,setMsg]=useState("")
  const deal=()=>{if(user.balance<bet||bet<=0)return;const d=shuf(mkDeck()),p=[d[0],d[2]],de=[d[1],d[3]];setDeck(d.slice(4));setPlayer(p);setDealer(de);onWin(-bet);setPhase("play");setMsg("");if(hv(p)===21)end([...p],[...de],true,d.slice(4),bet)}
  const end=(p,de,reveal,dk,ba)=>{const pv=hv(p);let dv=hv(de),deF=[...de],dkF=[...dk];if(reveal){while(dv<17){const[c,...rest]=dkF;deF=[...deF,c];dkF=rest;dv=hv(deF)}setDealer(deF);setDeck(dkF)}let out="",w=0;if(pv>21)out="BUST! You lose.";else if(dv>21){out="Dealer busts! Win!";w=ba*2}else if(pv===21&&p.length===2&&!(dv===21&&deF.length===2)){out="BLACKJACK! 3:2!";w=Math.floor(ba*2.5)}else if(pv>dv){out="You win!";w=ba*2}else if(pv===dv){out="Push.";w=ba}else out="Dealer wins.";if(w>0)onWin(w,`Blackjack: ${out} +${fmt(w-ba)}`);else onWin(0,`Blackjack: ${out} -${fmt(ba)}`);setMsg(out);setPhase("done")}
  const hit=()=>{const[c,...rest]=deck;const p=[...player,c];setPlayer(p);setDeck(rest);if(hv(p)>=21)end(p,dealer,true,rest,bet)}
  const stand=()=>end(player,dealer,true,deck,bet)
  const dbl=()=>{if(user.balance<bet)return;onWin(-bet);const nb=bet*2;const[c,...rest]=deck;const p=[...player,c];setPlayer(p);setDeck(rest);end(p,dealer,true,rest,nb)}
  const B=({children,onClick,disabled})=><button onClick={onClick} disabled={disabled} style={{padding:"10px 22px",borderRadius:8,fontSize:12,fontWeight:700,letterSpacing:1,cursor:disabled?"not-allowed":"pointer",background:disabled?"#1a1308":"#1a2a1a",color:disabled?C.muted:C.gold,border:`1px solid ${disabled?C.muted+"30":C.gold+"60"}`,fontFamily:"inherit",textTransform:"uppercase"}}>{children}</button>
  return(<div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:14,paddingTop:8}}>
    {phase!=="bet"&&<><div style={{textAlign:"center"}}><div style={{fontSize:9,color:`${C.gold}60`,letterSpacing:3,marginBottom:6}}>DEALER {phase==="done"?`(${hv(dealer)})`:""}</div><div style={{display:"flex",gap:4,justifyContent:"center"}}>{dealer.map((c,i)=><CardEl key={i} card={c} hidden={phase==="play"&&i===1}/>)}</div></div><div style={{width:"80%",height:1,background:`${C.gold}20`}}/><div style={{textAlign:"center"}}><div style={{fontSize:9,color:`${C.gold}60`,letterSpacing:3,marginBottom:6}}>YOU ({hv(player)})</div><div style={{display:"flex",gap:4,justifyContent:"center",flexWrap:"wrap"}}>{player.map((c,i)=><CardEl key={i} card={c} hidden={false}/>)}</div></div></>}
    {msg&&<div style={{textAlign:"center",padding:"8px 24px",borderRadius:8,background:"#1a1000",border:`1px solid ${C.gold}40`,animation:"popIn 0.3s ease"}}><div style={{fontSize:16,fontWeight:700,color:msg.includes("win")||msg.includes("BLACKJACK")?C.goldL:"#ffffff80"}}>{msg}</div></div>}
    {phase==="bet"&&<div style={{width:"100%",maxWidth:380}}><div style={{fontSize:11,color:`${C.gold}80`,letterSpacing:2,marginBottom:12,textAlign:"center"}}>PLACE YOUR BET</div><ChipPad bet={bet} setBet={setBet} stack={betStack} setStack={setBetStack} maxBet={user.balance}/></div>}
    {phase==="play"&&<div style={{display:"flex",gap:8,flexWrap:"wrap",justifyContent:"center"}}><B onClick={hit}>HIT</B><B onClick={stand}>STAND</B>{player.length===2&&user.balance>=bet&&<B onClick={dbl}>DOUBLE</B>}</div>}
    {(phase==="bet"||phase==="done")&&<GBtn onClick={deal} disabled={user.balance<bet||bet<=0}>🃏 {phase==="done"?"New Hand":"Deal"}</GBtn>}
  </div>)
}

// ─── BACCARAT ─────────────────────────────────────────────────────────────────
function BaccaratGame({user,onWin}){
  const [phase,setPhase]=useState("bet"),[bet,setBet]=useState(0),[betStack,setBetStack]=useState([]),[side,setSide]=useState("player"),[pC,setPC]=useState([]),[bC,setBC]=useState([]),[res,setRes]=useState(null)
  const bv=cards=>cards.reduce((s,c)=>s+(c.v>=10?0:c.v),0)%10
  const play=()=>{
    if(user.balance<bet||bet<=0)return;onWin(-bet)
    const d=shuf(mkDeck()),p=[d[0],d[2]],b=[d[1],d[3]];let dk=d.slice(4)
    if(bv(p)<=5){p.push(dk.shift())}
    if(bv(b)<=5){b.push(dk.shift())}
    setPC(p);setBC(b)
    const pv=bv(p),bval=bv(b),winner=pv>bval?"player":bval>pv?"banker":"tie"
    let win=0,msg=""
    if(side==="player"&&winner==="player"){win=bet*2;msg=`Player wins! +${fmt(bet)}`}
    else if(side==="banker"&&winner==="banker"){win=Math.floor(bet*1.95);msg=`Banker wins! +${fmt(win-bet)}`}
    else if(side==="tie"&&winner==="tie"){win=bet*9;msg=`TIE! +${fmt(win-bet)}`}
    else msg=`${winner==="tie"?"Tie":"Player wins"}. You lose.`
    if(win>0)onWin(win,`Baccarat: ${msg}`)
    setRes({msg,win,pv,bval,winner});setPhase("done")
  }
  return(<div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:16,paddingTop:8}}>
    <div style={{fontSize:11,color:C.muted,letterSpacing:3}}>PICK YOUR SIDE</div>
    <div style={{display:"flex",gap:10}}>
      {[{k:"player",l:"PLAYER",pay:"1:1"},{k:"tie",l:"TIE",pay:"8:1"},{k:"banker",l:"BANKER",pay:"0.95:1"}].map(s=><button key={s.k} onClick={()=>setSide(s.k)} style={{padding:"12px 20px",borderRadius:10,fontSize:12,fontWeight:700,cursor:"pointer",border:`2px solid ${side===s.k?C.gold:C.border}`,background:side===s.k?"#1a1308":"transparent",color:side===s.k?C.goldL:C.muted,fontFamily:"inherit",textAlign:"center"}}><div>{s.l}</div><div style={{fontSize:9,color:side===s.k?C.gold:C.muted,marginTop:2}}>{s.pay}</div></button>)}
    </div>
    {phase==="done"&&pC.length>0&&<>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:24,width:"100%",maxWidth:340}}>
        {[{label:"PLAYER",cards:pC,val:bv(pC)},{label:"BANKER",cards:bC,val:bv(bC)}].map(s=><div key={s.label} style={{textAlign:"center"}}><div style={{fontSize:9,color:C.muted,letterSpacing:3,marginBottom:8}}>{s.label} ({s.val})</div><div style={{display:"flex",gap:4,justifyContent:"center"}}>{s.cards.map((c,i)=><CardEl key={i} card={c} hidden={false}/>)}</div></div>)}
      </div>
      {res&&<div style={{textAlign:"center",padding:"10px 24px",borderRadius:8,background:"#1a1000",border:`1px solid ${C.gold}40`,animation:"popIn 0.3s ease"}}><div style={{fontSize:15,fontWeight:700,color:res.win>0?C.goldL:"#ffffff60"}}>{res.msg}</div></div>}
    </>}
    <ChipPad bet={bet} setBet={setBet} stack={betStack} setStack={setBetStack} maxBet={user.balance}/>
    {phase==="done"&&<GBtn onClick={()=>{setPhase("bet");setRes(null);setPC([]);setBC([]);setBet(0);setBetStack([])}}>🃏 New Round</GBtn>}
    {phase==="bet"&&<GBtn onClick={play} disabled={user.balance<bet||bet<=0}>🃏 Deal — {fmt(bet)}</GBtn>}
  </div>)
}

// ─── VIDEO POKER ──────────────────────────────────────────────────────────────
const POKER_PAYS={"Royal Flush":800,"Straight Flush":50,"Four of a Kind":25,"Full House":9,"Flush":6,"Straight":4,"Three of a Kind":3,"Two Pair":2,"Jacks or Better":1}
function classifyPoker(hand){
  const vals=hand.map(c=>RANKS.indexOf(c.r)),suits=hand.map(c=>c.s)
  const counts={};vals.forEach(v=>counts[v]=(counts[v]||0)+1)
  const groups=Object.values(counts).sort((a,b)=>b-a)
  const isFlush=suits.every(s=>s===suits[0])
  const sorted=[...vals].sort((a,b)=>a-b)
  const isStr=sorted[4]-sorted[0]===4&&new Set(sorted).size===5
  const isRoyal=isFlush&&isStr&&sorted[0]===8
  if(isRoyal)return"Royal Flush"
  if(isFlush&&isStr)return"Straight Flush"
  if(groups[0]===4)return"Four of a Kind"
  if(groups[0]===3&&groups[1]===2)return"Full House"
  if(isFlush)return"Flush"
  if(isStr)return"Straight"
  if(groups[0]===3)return"Three of a Kind"
  if(groups[0]===2&&groups[1]===2)return"Two Pair"
  if(groups[0]===2){const pv=parseInt(Object.keys(counts).find(k=>counts[k]===2));if(pv===0||pv>=9)return"Jacks or Better"}
  return null
}
function VideoPoker({user,onWin}){
  const [deck,setDeck]=useState([]),[hand,setHand]=useState([]),[held,setHeld]=useState([false,false,false,false,false]),[phase,setPhase]=useState("bet"),[bet,setBet]=useState(0),[betStack,setBetStack]=useState([]),[result,setResult]=useState(null)
  const dealI=()=>{if(user.balance<bet||bet<=0)return;onWin(-bet);const d=shuf(mkDeck());setHand(d.slice(0,5));setDeck(d.slice(5));setHeld([false,false,false,false,false]);setResult(null);setPhase("hold")}
  const draw=()=>{let dk=[...deck],h=[...hand];held.forEach((keep,i)=>{if(!keep)h[i]=dk.shift()});setHand(h);setDeck(dk);const rank=classifyPoker(h),mult=rank?POKER_PAYS[rank]:0;if(mult>0){const w=bet*mult;onWin(w,`Video Poker: ${rank}`);setResult({rank,win:w})}else setResult({rank:null,win:0});setPhase("result")}
  const toggleH=i=>{if(phase!=="hold")return;setHeld(h=>{const n=[...h];n[i]=!n[i];return n})}
  return(<div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:14,paddingTop:8}}>
    <div style={{display:"flex",gap:4,flexWrap:"wrap",justifyContent:"center",marginBottom:4}}>{Object.entries(POKER_PAYS).map(([k,v])=><div key={k} style={{fontSize:9,color:result?.rank===k?C.goldL:C.muted,padding:"2px 8px",background:result?.rank===k?`${C.gold}20`:"transparent",borderRadius:4}}>{k}: {v}×</div>)}</div>
    {hand.length>0&&<div style={{display:"flex",gap:6,justifyContent:"center"}}>{hand.map((c,i)=><div key={i} style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4}}><CardEl card={c} hidden={false}/>{phase==="hold"&&<button onClick={()=>toggleH(i)} style={{fontSize:9,padding:"3px 8px",borderRadius:4,cursor:"pointer",fontFamily:"inherit",fontWeight:700,border:`1px solid ${held[i]?C.gold:C.border}`,background:held[i]?`${C.gold}20`:"transparent",color:held[i]?C.gold:C.muted,letterSpacing:1}}>HOLD</button>}</div>)}</div>}
    {result&&<div style={{textAlign:"center",padding:"10px 24px",borderRadius:8,background:"#1a1000",border:`1px solid ${C.gold}40`,animation:"popIn 0.3s ease"}}><div style={{fontSize:15,fontWeight:700,color:result.win>0?C.goldL:"#ffffff60"}}>{result.rank||"No Win"}</div></div>}
    <ChipPad bet={bet} setBet={setBet} stack={betStack} setStack={setBetStack} maxBet={user.balance}/>
    {(phase==="bet"||phase==="result")&&<GBtn onClick={dealI} disabled={user.balance<bet||bet<=0}>🂡 {phase==="result"?"New Game":"Deal"}</GBtn>}
    {phase==="hold"&&<GBtn onClick={draw} pulse>🔄 Draw Cards</GBtn>}
  </div>)
}

// ─── HI-LO ────────────────────────────────────────────────────────────────────
function HiLo({user,onWin}){
  const [current,setCurrent]=useState(null),[bet,setBet]=useState(0),[betStack,setBetStack]=useState([]),[streak,setStreak]=useState(0),[banked,setBanked]=useState(0),[msg,setMsg]=useState(""),[phase,setPhase]=useState("start")
  const start=()=>{if(user.balance<bet||bet<=0)return;onWin(-bet);setCurrent(shuf(mkDeck())[0]);setStreak(0);setBanked(0);setMsg("");setPhase("guess")}
  const guess=dir=>{const next=shuf(mkDeck())[0],cv=RANKS.indexOf(current.r),nv=RANKS.indexOf(next.r);const ok=(dir==="hi"&&nv>cv)||(dir==="lo"&&nv<cv);if(ok){const ns=streak+1,p=Math.pow(1.8,ns);setCurrent(next);setStreak(ns);setBanked(Math.floor(bet*p));setMsg(`✓ ${ns} in a row! Potential: ${fmt(Math.floor(bet*p))}`)}else{setMsg("✗ Wrong! Lost.");setCurrent(next);setPhase("done");onWin(0,`Hi-Lo: Lost ${fmt(bet)}`)}}
  const bank=()=>{if(banked<=0)return;onWin(banked+bet,`Hi-Lo: Banked ${fmt(banked)}`);setMsg(`💰 Banked ${fmt(banked)}!`);setPhase("done")}
  return(<div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:16,paddingTop:8}}>
    <div style={{textAlign:"center"}}><div style={{fontSize:10,color:C.muted,letterSpacing:3}}>STREAK: {streak} 🔥</div>{streak>0&&<div style={{fontSize:13,color:C.goldL,marginTop:4}}>Potential win: {fmt(banked)}</div>}</div>
    {current&&<CardEl card={current} hidden={false}/>}
    {msg&&<div style={{fontSize:12,color:msg.startsWith("✓")?C.goldL:msg.startsWith("💰")?C.greenL:"#ff6666",textAlign:"center",padding:"8px 20px",borderRadius:8,background:"#1a1000",animation:"popIn 0.3s ease"}}>{msg}</div>}
    {phase==="guess"&&<div style={{display:"flex",gap:12}}><button onClick={()=>guess("hi")} style={{padding:"14px 28px",borderRadius:10,fontSize:14,fontWeight:700,cursor:"pointer",background:"#0a2a0a",color:C.greenL,border:`2px solid ${C.green}60`,fontFamily:"inherit"}}>⬆ HIGHER</button><button onClick={()=>guess("lo")} style={{padding:"14px 28px",borderRadius:10,fontSize:14,fontWeight:700,cursor:"pointer",background:"#2a0808",color:"#ff6666",border:"2px solid #ff666660",fontFamily:"inherit"}}>⬇ LOWER</button></div>}
    {phase==="guess"&&streak>0&&<GBtn onClick={bank} outline>💰 Bank {fmt(banked)}</GBtn>}
    <ChipPad bet={bet} setBet={setBet} stack={betStack} setStack={setBetStack} maxBet={user.balance}/>
    {(phase==="start"||phase==="done")&&<GBtn onClick={start} disabled={user.balance<bet||bet<=0} pulse={phase==="start"}>🃏 {phase==="done"?"Play Again":"Start — "+fmt(bet)}</GBtn>}
  </div>)
}

// ─── DICE ─────────────────────────────────────────────────────────────────────
const DICE_F=["⚀","⚁","⚂","⚃","⚄","⚅"]
const DPAYS={2:35,3:17,4:11,5:8,6:6,7:5,8:6,9:8,10:11,11:17,12:35}
function DiceGame({user,onWin}){
  const [bet,setBet]=useState(0),[betStack,setBetStack]=useState([]),[target,setTarget]=useState(null),[dice,setDice]=useState([null,null]),[rolling,setRolling]=useState(false),[res,setRes]=useState(null)
  const roll=()=>{if(!target||user.balance<bet||rolling||bet<=0)return;onWin(-bet);setRolling(true);setRes(null);let tks=0;const iv=setInterval(()=>{setDice([Math.floor(Math.random()*6),Math.floor(Math.random()*6)]);if(++tks>=12){clearInterval(iv);setRolling(false);const d1=Math.floor(Math.random()*6),d2=Math.floor(Math.random()*6);setDice([d1,d2]);const sum=d1+d2+2,won=sum===target;if(won){const w=bet*DPAYS[target];onWin(w,`Dice: Rolled ${sum}! +${fmt(w-bet)}`);setRes({won:true,msg:`${sum}! +${fmt(w-bet)}`})}else setRes({won:false,msg:`Rolled ${sum}. Lost.`})}},80)}
  return(<div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:14,paddingTop:8}}>
    <div style={{display:"flex",gap:20,justifyContent:"center",marginBottom:8}}>{dice.map((d,i)=><div key={i} style={{fontSize:56,animation:rolling?"diceRoll 0.08s infinite":"none",filter:res?.won?"drop-shadow(0 0 12px #f0d080)":"none"}}>{d!==null?DICE_F[d]:"🎲"}</div>)}</div>
    <div style={{fontSize:10,color:C.muted,letterSpacing:3}}>PICK YOUR NUMBER (SUM OF 2 DICE)</div>
    <div style={{display:"flex",gap:6,flexWrap:"wrap",justifyContent:"center",maxWidth:320}}>{Array.from({length:11},(_,i)=>i+2).map(n=><button key={n} onClick={()=>setTarget(n)} style={{width:44,height:44,borderRadius:8,fontSize:13,fontWeight:700,cursor:"pointer",border:`2px solid ${target===n?C.gold:C.border}`,background:target===n?`${C.gold}20`:"transparent",color:target===n?C.goldL:C.muted,fontFamily:"inherit",position:"relative"}}>{n}<div style={{position:"absolute",bottom:2,left:0,right:0,textAlign:"center",fontSize:7,color:`${C.gold}70`}}>{DPAYS[n]}×</div></button>)}</div>
    {res&&<div style={{textAlign:"center",padding:"10px 24px",borderRadius:8,background:"#1a1000",border:`1px solid ${C.gold}40`,animation:"popIn 0.3s ease"}}><div style={{fontSize:15,fontWeight:700,color:res.won?C.goldL:"#ffffff60"}}>{res.msg}</div></div>}
    <ChipPad bet={bet} setBet={setBet} stack={betStack} setStack={setBetStack} maxBet={user.balance}/>
    <GBtn onClick={roll} disabled={!target||user.balance<bet||rolling||bet<=0}>{rolling?"Rolling…":"🎲 Roll — "+fmt(bet)}</GBtn>
  </div>)
}

// ─── KENO ─────────────────────────────────────────────────────────────────────
const KENO_P={1:{1:2},2:{2:10,1:1},3:{3:45,2:5},4:{4:100,3:10,2:2},5:{5:500,4:50,3:10,2:2}}
function KenoGame({user,onWin}){
  const [picked,setPicked]=useState(new Set()),[drawn,setDrawn]=useState(new Set()),[bet,setBet]=useState(0),[betStack,setBetStack]=useState([]),[res,setRes]=useState(null),[phase,setPhase]=useState("pick")
  const toggle=n=>{if(phase!=="pick")return;setPicked(p=>{const np=new Set(p);if(np.has(n))np.delete(n);else if(np.size<5)np.add(n);return np})}
  const play=()=>{
    if(picked.size===0||user.balance<bet||bet<=0)return;onWin(-bet);setPhase("draw")
    const draw=new Set(shuf(Array.from({length:40},(_,i)=>i+1)).slice(0,10))
    setDrawn(draw)
    const matches=[...picked].filter(n=>draw.has(n)).length
    const mult=(KENO_P[picked.size]||{})[matches]||0
    if(mult>0){const w=bet*mult;onWin(w,`Keno: ${matches} matches +${fmt(w-bet)}`);setRes({matches,win:w,msg:`${matches}/${picked.size} match${matches!==1?"es":""}! +${fmt(w-bet)}`})}
    else setRes({matches,win:0,msg:`${matches}/${picked.size} matches — no win.`})
    setPhase("done")
  }
  return(<div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:14,paddingTop:4}}>
    <div style={{display:"flex",gap:16,fontSize:11,color:C.muted}}><span>Pick up to <span style={{color:C.goldL}}>5 numbers</span></span><span>Selected: <span style={{color:C.gold}}>{picked.size}/5</span></span></div>
    <div style={{display:"grid",gridTemplateColumns:"repeat(8,1fr)",gap:5,maxWidth:360}}>{Array.from({length:40},(_,i)=>i+1).map(n=>{const ip=picked.has(n),id=drawn.has(n),ih=ip&&id;return<button key={n} onClick={()=>toggle(n)} style={{aspectRatio:"1",borderRadius:6,fontSize:12,fontWeight:700,cursor:phase!=="pick"?"default":"pointer",border:`2px solid ${ih?"#f0d080":id?"#2ecc7140":ip?C.gold:C.border}`,background:ih?`${C.gold}30`:id&&!ip?"#0a1a0a":ip?"#1a1308":"transparent",color:ih?C.goldL:id?"#2ecc71":ip?C.gold:C.muted,fontFamily:"inherit"}}>{n}</button>})}</div>
    {res&&<div style={{textAlign:"center",padding:"10px 24px",borderRadius:8,background:"#1a1000",border:`1px solid ${C.gold}40`,animation:"popIn 0.3s ease"}}><div style={{fontSize:15,fontWeight:700,color:res.win>0?C.goldL:"#ffffff60"}}>{res.msg}</div></div>}
    <ChipPad bet={bet} setBet={setBet} stack={betStack} setStack={setBetStack} maxBet={user.balance}/>
    {phase==="pick"&&<GBtn onClick={play} disabled={picked.size===0||user.balance<bet||bet<=0}>🎱 Play Keno — {fmt(bet)}</GBtn>}
    {phase==="done"&&<GBtn onClick={()=>{setPicked(new Set());setDrawn(new Set());setRes(null);setPhase("pick");setBet(0);setBetStack([])}}>🔄 New Round</GBtn>}
  </div>)
}

// ─── COIN FLIP ────────────────────────────────────────────────────────────────
function CoinFlip({user,onWin}){
  const [bet,setBet]=useState(0),[betStack,setBetStack]=useState([]),[side,setSide]=useState("heads"),[flipping,setFlipping]=useState(false),[res,setRes]=useState(null),[coin,setCoin]=useState("🪙")
  const flip=()=>{if(flipping||user.balance<bet||bet<=0)return;onWin(-bet);setFlipping(true);setRes(null);let tks=0;const iv=setInterval(()=>{setCoin(tks%2===0?"🟡":"⚫");if(++tks>=16){clearInterval(iv);setFlipping(false);const r=Math.random()<0.5?"heads":"tails";setCoin(r==="heads"?"🟡":"⚫");if(r===side){const w=bet*2;onWin(w,`Coin: ${r} +${fmt(w-bet)}`);setRes({won:true,msg:`${r.toUpperCase()}! +${fmt(w-bet)}`})}else setRes({won:false,msg:`${r.toUpperCase()} — you lose.`})}},80)}
  return(<div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:20,paddingTop:16}}>
    <div style={{fontSize:80,animation:flipping?"diceRoll 0.16s infinite":"none",filter:res?.won?"drop-shadow(0 0 20px #f0d080)":"none"}}>{coin}</div>
    <div style={{display:"flex",gap:12}}>{["heads","tails"].map(s=><button key={s} onClick={()=>setSide(s)} style={{padding:"14px 32px",borderRadius:10,fontSize:14,fontWeight:700,cursor:"pointer",border:`2px solid ${side===s?C.gold:C.border}`,background:side===s?`${C.gold}20`:"transparent",color:side===s?C.goldL:C.muted,fontFamily:"inherit",textTransform:"uppercase"}}>{s}</button>)}</div>
    {res&&<div style={{textAlign:"center",padding:"10px 24px",borderRadius:8,background:"#1a1000",border:`1px solid ${C.gold}40`,animation:"popIn 0.3s ease"}}><div style={{fontSize:15,fontWeight:700,color:res.won?C.goldL:"#ffffff60"}}>{res.msg}</div></div>}
    <ChipPad bet={bet} setBet={setBet} stack={betStack} setStack={setBetStack} maxBet={user.balance}/>
    <GBtn onClick={flip} disabled={flipping||user.balance<bet||bet<=0} pulse={!flipping}>{flipping?"Flipping…":"🪙 Flip — "+fmt(bet)}</GBtn>
  </div>)
}

// ─── POPCORN ──────────────────────────────────────────────────────────────────
function PopcornGame({user,onWin}){
  const [bet,setBet]=useState(0),[betStack,setBetStack]=useState([]),[phase,setPhase]=useState("bet"),[grid,setGrid]=useState([]),[revealed,setRevealed]=useState([]),[burnIdx,setBurnIdx]=useState(null),[popped,setPopped]=useState(0),[msg,setMsg]=useState(""),[busy,setBusy]=useState(false)
  const start=()=>{if(user.balance<bet||bet<=0)return;onWin(-bet);const bi=Math.floor(Math.random()*20);const g=Array.from({length:20},(_,i)=>i===bi?"burnt":"pop");setGrid(g);setBurnIdx(bi);setRevealed([]);setPopped(0);setMsg("");setPhase("play")}
  const tap=i=>{if(phase!=="play"||revealed.includes(i)||busy)return;setBusy(true);setTimeout(()=>{if(grid[i]==="burnt"){setRevealed(r=>[...r,i]);setMsg("💥 Burnt! Lost everything.");onWin(0,"Popcorn: burnt");setPhase("done")}else{const np=popped+1;setPopped(np);setRevealed(r=>[...r,i]);const m=Math.min(100,np*5)/10;setMsg("🍿 "+np+" popped! Potential: "+fmt(Math.floor(bet*m)))};setBusy(false)},120)}
  const cashOut=()=>{if(phase!=="play"||popped===0)return;const m=Math.min(100,popped*5)/10,w=Math.floor(bet*m);onWin(w,"Popcorn: ×"+m+" = "+fmt(w));setMsg("💰 Cashed! ×"+m+" = +"+fmt(w));setRevealed(Array.from({length:20},(_,i)=>i));setPhase("done")}
  const mult=popped>0?Math.min(100,popped*5)/10:0
  return(<div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:14,paddingTop:8}}>
    <div style={{textAlign:"center"}}><div style={{fontSize:11,color:C.muted,letterSpacing:3}}>POP KERNELS · AVOID THE BURNT ONE</div><div style={{fontSize:10,color:C.muted,marginTop:4}}>Each kernel +0.5× · Max <span style={{color:C.goldL}}>100×</span></div></div>
    <div style={{display:"flex",gap:20,justifyContent:"center"}}>
      {[{l:"POPPED",v:popped,c:C.goldL},{l:"MULT",v:mult?"×"+mult:"—",c:mult>=10?C.greenL:C.gold},{l:"WIN",v:popped>0?fmt(Math.floor(bet*mult)):"—",c:C.greenL}].map(w=><div key={w.l} style={{textAlign:"center"}}><div style={{fontSize:9,color:C.muted,letterSpacing:2}}>{w.l}</div><div style={{fontSize:22,fontWeight:700,color:w.c}}>{w.v}</div></div>)}
    </div>
    {phase!=="bet"&&<div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:8,width:"100%",maxWidth:340}}>{grid.map((cell,i)=>{const isRev=revealed.includes(i),isBurnt=cell==="burnt";return<button key={i} onClick={()=>tap(i)} className={!isRev&&phase==="play"?"btn-glow":""} style={{aspectRatio:"1",borderRadius:12,fontSize:22,cursor:!isRev&&phase==="play"?"pointer":"default",background:isRev?isBurnt?"#3a0808":"#0a2a0a":"#2a1a00",border:"2px solid "+(isRev?isBurnt?"#c0392b60":C.green+"60":C.gold+"30"),display:"flex",alignItems:"center",justifyContent:"center",animation:isRev&&!isBurnt?"popIn 0.25s ease":"none"}}>{isRev?isBurnt?"🔥":"🍿":"🌽"}</button>})}</div>}
    {msg&&<div style={{fontSize:14,fontWeight:700,color:msg.startsWith("💰")||msg.startsWith("🍿")?C.goldL:"#ff6666",textAlign:"center",padding:"10px 20px",borderRadius:12,background:"#1a1000",animation:"popIn 0.3s ease"}}>{msg}</div>}
    <ChipPad bet={bet} setBet={setBet} stack={betStack} setStack={setBetStack} maxBet={user.balance}/>
    {phase==="bet"&&<GBtn onClick={start} disabled={user.balance<bet||bet<=0} pulse>🍿 Start — {fmt(bet)}</GBtn>}
    {phase==="play"&&<div style={{display:"flex",gap:10,width:"100%"}}><GBtn onClick={cashOut} disabled={popped===0} outline style={{flex:1}}>💰 Cash Out ×{mult||"?"}</GBtn><div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,color:C.muted}}>Tap a kernel!</div></div>}
    {phase==="done"&&<GBtn onClick={()=>{setPhase("bet");setGrid([]);setRevealed([]);setPopped(0);setMsg("");setBet(0);setBetStack([])}} full>🍿 Play Again</GBtn>}
  </div>)
}

// ─── SHOP ─────────────────────────────────────────────────────────────────────
const ICE_CREAM_PRICE = 500_000_000_000

function ShopTab({user, onPurchase}) {
  const [owned, setOwned] = useState(() => {
    const users = getUsers()
    return !!(users[user.username]?.iceCream)
  })
  const [msg, setMsg] = useState(null)

  const buy = () => {
    const users = getUsers(); const u = users[user.username]; if(!u) return
    if(u.balance < ICE_CREAM_PRICE) { setMsg("broke"); return }
    users[user.username].balance -= ICE_CREAM_PRICE
    users[user.username].iceCream = true
    saveUsersLAN(users)
    onPurchase(-ICE_CREAM_PRICE, 0, `bought the $500B ice cream 🍦`)
    user.balance -= ICE_CREAM_PRICE
    setOwned(true); setMsg("bought")
  }

  const canAfford = user.balance >= ICE_CREAM_PRICE

  return (
    <div style={{maxWidth:480}}>
      <div style={{fontFamily:"'Cinzel',serif",fontSize:13,color:C.gold,letterSpacing:3,marginBottom:20}}>🛒 SHOP</div>
      <div style={{background:C.panel,border:`1px solid ${owned?"#c9a84c50":C.border}`,borderRadius:16,padding:28,textAlign:"center",position:"relative",overflow:"hidden"}}>
        {owned&&<div style={{position:"absolute",top:12,right:12,background:"#c9a84c22",border:`1px solid ${C.gold}`,borderRadius:20,padding:"3px 10px",fontSize:9,letterSpacing:2,color:C.gold,fontWeight:700}}>OWNED</div>}
        <div style={{position:"absolute",inset:0,background:`radial-gradient(circle at 50% 0%,#c9a84c08,transparent 60%)`,pointerEvents:"none"}}/>
        <img src="https://upload.wikimedia.org/wikipedia/commons/thumb/7/7f/Creamy_swirl_ice_cream_cone.jpg/640px-Creamy_swirl_ice_cream_cone.jpg" alt="Ice Cream" style={{width:160,height:160,objectFit:"cover",borderRadius:"50%",border:`3px solid ${C.gold}40`,marginBottom:18,boxShadow:`0 0 40px #c9a84c30`}}/>
        <div style={{fontFamily:"'Cinzel',serif",fontSize:20,color:C.goldL,marginBottom:6}}>Premium Ice Cream</div>
        <div style={{fontSize:12,color:C.muted,marginBottom:20,lineHeight:1.6}}>The finest ice cream money can buy.<br/><span style={{color:"#ffffff40"}}>Literally.</span></div>
        <div style={{fontSize:26,fontWeight:700,color:C.goldL,marginBottom:6,fontFamily:"'Cinzel',serif"}}>$500,000,000,000</div>
        <div style={{fontSize:10,color:C.muted,letterSpacing:2,marginBottom:22}}>500 BILLION DOLLARS</div>
        {msg==="broke"&&<div style={{fontSize:11,color:"#e74c3c",background:"#2a0808",padding:"8px 14px",borderRadius:8,marginBottom:14,animation:"popIn 0.2s ease"}}>You can't afford this 💀 keep gambling</div>}
        {msg==="bought"&&<div style={{fontSize:11,color:C.greenL,background:"#0a2a0a",padding:"8px 14px",borderRadius:8,marginBottom:14,animation:"popIn 0.2s ease"}}>Enjoy your ice cream 🍦</div>}
        {owned ? <div style={{fontSize:32,marginTop:4}}>🍦 ✓</div>
          : <GBtn onClick={buy} full disabled={!canAfford} pulse={canAfford}>{canAfford?"Buy Now 🍦":"Can't Afford 😔"}</GBtn>}
        {!canAfford&&!owned&&<div style={{fontSize:10,color:C.muted,marginTop:12}}>Need {fmt(ICE_CREAM_PRICE-user.balance)} more</div>}
      </div>
    </div>
  )
}

// ─── LOBBY ────────────────────────────────────────────────────────────────────
const GAMES=[
  {id:"slots",icon:"🎰",name:"Slots",desc:"3-reel machine. Triple 💎 pays 500×.",tag:"CLASSIC"},
  {id:"roulette",icon:"🎡",name:"Roulette",desc:"Full wheel · 35:1 straight up.",tag:"CLASSIC"},
  {id:"blackjack",icon:"🃏",name:"Blackjack",desc:"Beat the dealer. Blackjack pays 3:2.",tag:"SKILL"},
  {id:"baccarat",icon:"🎴",name:"Baccarat",desc:"Player vs Banker · 8:1 tie.",tag:"ELEGANT"},
  {id:"videopoker",icon:"🂱",name:"Video Poker",desc:"Jacks or Better · 800× royal flush.",tag:"SKILL"},
  {id:"hilo",icon:"⬆⬇",name:"Hi-Lo",desc:"Higher or lower · streak pays.",tag:"STREAK"},
  {id:"dice",icon:"🎲",name:"Dice",desc:"Pick the sum · up to 35:1.",tag:"CHANCE"},
  {id:"keno",icon:"🎱",name:"Keno",desc:"Pick 5 numbers · 500× max.",tag:"LUCK"},
  {id:"coinflip",icon:"🪙",name:"Coin Flip",desc:"Double or nothing.",tag:"QUICK"},
  {id:"popcorn",icon:"🍿",name:"Popcorn",desc:"Pop kernels · avoid the burnt one · up to 100×.",tag:"RISKY"},
]

function Lobby({user,onCrash,onLogout,onSoloParty,onLAN}) {
  const [tab,setTab]=useState("home")
  const [soloGame,setSoloGame]=useState(null)
  const [partyId,setPartyId]=useState(null)
  const [partyCode,setPartyCode]=useState(null)
  const [leaderboard,setLeaderboard]=useState([])
  const [activity,setActivity]=useState([])

  useEffect(()=>{
    const load=()=>{
      const users=getUsers()
      setLeaderboard(Object.entries(users).map(([k,v])=>({username:k,...v})).sort((a,b)=>b.balance-a.balance).slice(0,10))
      setActivity(getActivity().slice(0,15))
    }
    load();const iv=setInterval(load,2000);return()=>clearInterval(iv)
  },[])

  const handleWin=useCallback((delta,logMsg)=>{
    const nb=updateBalance(user.username,delta,delta>0?delta:0,logMsg)
    if(nb!==null) user.balance=nb
    // report result to party
    if(partyId&&delta!==0){
      const rooms=getSoloRooms()
      if(rooms[partyId]){
        if(!rooms[partyId].results) rooms[partyId].results={}
        rooms[partyId].results[user.username]={delta,t:Date.now()}
        rooms[partyId].lastSeen=Date.now()
        saveSoloRoomsLAN(rooms)
      }
    }
  },[user,partyId])

  const addFunds=()=>{
    const users=getUsers();if(users[user.username]){users[user.username].balance+=500;user.balance+=500;saveUsersLAN(users)}
  }

  const leaveParty=()=>{ setPartyId(null); setPartyCode(null) }

  if(soloGame) return(
    <div style={{minHeight:"100vh",background:C.bg,color:C.text}}>
      <div style={{borderBottom:`1px solid ${C.border}`,background:"#0a080090",padding:"12px 20px",display:"flex",alignItems:"center",justifyContent:"space-between",backdropFilter:"blur(12px)",position:"sticky",top:0,zIndex:50}}>
        <div style={{display:"flex",gap:10,alignItems:"center"}}>
          <button onClick={()=>setSoloGame(null)} style={{background:"transparent",border:`1px solid ${C.border}`,color:C.gold,borderRadius:8,padding:"6px 12px",cursor:"pointer",fontSize:12,fontFamily:"inherit"}}>← Lobby</button>
          <span style={{fontFamily:"'Cinzel',serif",fontSize:14,color:C.gold}}>{GAMES.find(g=>g.id===soloGame)?.icon} {GAMES.find(g=>g.id===soloGame)?.name}</span>
          {partyCode&&<span style={{fontSize:10,padding:"3px 8px",borderRadius:5,background:`${C.gold}15`,border:`1px solid ${C.gold}40`,color:C.gold,letterSpacing:1}}>🎮 {partyCode}</span>}
        </div>
        <div style={{display:"flex",gap:10,alignItems:"center"}}>
          <div style={{padding:"6px 14px",borderRadius:20,background:"#1a1308",border:`1px solid ${C.gold}40`,fontSize:13,fontWeight:700,color:user.balance<50?C.red:C.goldL}}>💰 {fmt(user.balance)}</div>
          {user.balance<50&&<GBtn sm onClick={addFunds}>+$500</GBtn>}
        </div>
      </div>
      <div style={{maxWidth:520,margin:"0 auto",padding:"20px 16px"}}>
        {partyId&&<SoloPartyPanel roomId={partyId} user={user} game={soloGame}/>}
        {soloGame==="slots"&&<SlotsGame user={user} onWin={handleWin} partyId={partyId}/>}
        {soloGame==="roulette"&&<RouletteGame user={user} onWin={handleWin}/>}
        {soloGame==="blackjack"&&<BlackjackGame user={user} onWin={handleWin}/>}
        {soloGame==="baccarat"&&<BaccaratGame user={user} onWin={handleWin}/>}
        {soloGame==="videopoker"&&<VideoPoker user={user} onWin={handleWin}/>}
        {soloGame==="hilo"&&<HiLo user={user} onWin={handleWin}/>}
        {soloGame==="dice"&&<DiceGame user={user} onWin={handleWin}/>}
        {soloGame==="keno"&&<KenoGame user={user} onWin={handleWin}/>}
        {soloGame==="coinflip"&&<CoinFlip user={user} onWin={handleWin}/>}
        {soloGame==="popcorn"&&<PopcornGame user={user} onWin={handleWin}/>}
      </div>
    </div>
  )

  return(
    <div style={{minHeight:"100vh",background:C.bg,color:C.text}}>
      <div style={{borderBottom:`1px solid ${C.border}`,background:"#0a080090",padding:"12px 20px",display:"flex",alignItems:"center",justifyContent:"space-between",backdropFilter:"blur(12px)",position:"sticky",top:0,zIndex:50}}>
        <div style={{fontFamily:"'Cinzel Decorative',serif",fontSize:18,color:C.gold,letterSpacing:2,animation:"shimmer 3s ease-in-out infinite"}}>♠ Royal Flush</div>
        <div style={{display:"flex",gap:10,alignItems:"center"}}>
          {user.balance<50&&<GBtn sm onClick={addFunds}>+$500</GBtn>}
          <div style={{padding:"6px 14px",borderRadius:20,background:"#1a1308",border:`1px solid ${C.gold}40`,fontSize:13,fontWeight:700,color:user.balance<50?C.red:C.goldL}}>💰 {fmt(user.balance)}</div>
          <span style={{fontSize:12,color:C.muted}}>👤 {user.displayName}</span>
          <GBtn sm outline onClick={onLogout}>Logout</GBtn>
        </div>
      </div>
      <div style={{display:"flex",borderBottom:`1px solid ${C.border}`,background:"#08060090"}}>
        {[{id:"home",l:"🏠 Home"},{id:"crash",l:"💥 Crash"},{id:"solo",l:"🎮 Solo"},{id:"board",l:"🏆 Ranks"},{id:"shop",l:"🛒 Shop"}].map(t=><button key={t.id} onClick={()=>setTab(t.id)} style={{padding:"12px 20px",fontSize:11,fontWeight:700,letterSpacing:1,cursor:"pointer",border:"none",background:"transparent",color:tab===t.id?C.goldL:C.muted,borderBottom:tab===t.id?`2px solid ${C.gold}`:"2px solid transparent",fontFamily:"inherit",textTransform:"uppercase",transition:"all 0.2s"}}>{t.l}</button>)}
      </div>
      <div style={{maxWidth:920,margin:"0 auto",padding:"20px 16px"}}>
        {tab==="home"&&<div style={{display:"grid",gridTemplateColumns:"1fr 300px",gap:16,alignItems:"start"}}>
          <div>
            <div style={{background:`linear-gradient(135deg,#1a1200,#0d0a00)`,border:`1px solid ${C.gold}30`,borderRadius:14,padding:24,marginBottom:14,position:"relative",overflow:"hidden"}}>
              <div style={{position:"absolute",right:-10,top:-20,fontSize:100,opacity:0.04}}>♠</div>
              <div style={{fontFamily:"'Cinzel',serif",fontSize:10,color:C.muted,letterSpacing:4,marginBottom:4}}>WELCOME BACK</div>
              <div style={{fontFamily:"'Cinzel',serif",fontSize:22,fontWeight:700,color:C.goldL,marginBottom:14}}>{user.displayName}</div>
              <div style={{display:"flex",gap:24,flexWrap:"wrap"}}>{[{l:"Balance",v:fmt(user.balance),c:C.goldL},{l:"Won",v:fmt(user.totalWon||0),c:C.greenL},{l:"Games",v:user.gamesPlayed||0,c:C.gold}].map(s=><div key={s.l}><div style={{fontSize:9,color:C.muted,letterSpacing:2,marginBottom:2}}>{s.l}</div><div style={{fontSize:18,fontWeight:700,color:s.c}}>{s.v}</div></div>)}</div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              <button onClick={onCrash} className="hover-card" style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:12,padding:"18px",cursor:"pointer",textAlign:"left",color:C.text}}><div style={{fontSize:32,marginBottom:8}}>💥</div><div style={{fontFamily:"'Cinzel',serif",fontSize:13,color:C.goldL,marginBottom:4}}>Crash Rooms</div><div style={{fontSize:11,color:C.muted}}>Multiplayer</div></button>
              <button onClick={()=>setTab("solo")} className="hover-card" style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:12,padding:"18px",cursor:"pointer",textAlign:"left",color:C.text}}><div style={{fontSize:32,marginBottom:8}}>🎮</div><div style={{fontFamily:"'Cinzel',serif",fontSize:13,color:C.goldL,marginBottom:4}}>Solo Games</div><div style={{fontSize:11,color:C.muted}}>Roulette · Slots · BJ</div></button>
              <button onClick={onSoloParty} className="hover-card" style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:12,padding:"18px",cursor:"pointer",textAlign:"left",color:C.text}}><div style={{fontSize:32,marginBottom:8}}>🎉</div><div style={{fontFamily:"'Cinzel',serif",fontSize:13,color:C.goldL,marginBottom:4}}>Party</div><div style={{fontSize:11,color:C.muted}}>Play together</div></button>
              <button onClick={onLAN} className="hover-card" style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:12,padding:"18px",cursor:"pointer",textAlign:"left",color:C.text}}><div style={{fontSize:32,marginBottom:8}}>📡</div><div style={{fontFamily:"'Cinzel',serif",fontSize:13,color:C.goldL,marginBottom:4}}>LAN</div><div style={{fontSize:11,color:C.muted}}>Same WiFi · cross-device</div></button>
            </div>
          </div>
          <div style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:12,overflow:"hidden"}}>
            <div style={{padding:"12px 16px",borderBottom:`1px solid ${C.border}`,display:"flex",alignItems:"center",gap:6}}><div style={{width:6,height:6,borderRadius:"50%",background:C.greenL,boxShadow:`0 0 6px ${C.greenL}`}}/><span style={{fontSize:9,letterSpacing:3,color:C.muted}}>LIVE ACTIVITY</span></div>
            <div style={{maxHeight:300,overflowY:"auto"}}>
              {activity.length===0&&<div style={{padding:20,textAlign:"center",fontSize:11,color:C.muted}}>No activity yet</div>}
              {activity.map((a,i)=><div key={i} style={{padding:"8px 16px",borderBottom:`1px solid ${C.border}`,animation:"logIn 0.3s ease"}}><div style={{fontSize:11,color:a.msg.includes("Won")||a.msg.includes("joined")||a.msg.includes("cashed")?C.goldL:"#ffffff55"}}>{a.msg}</div><div style={{fontSize:9,color:C.muted}}>{a.t}</div></div>)}
            </div>
          </div>
        </div>}

        {tab==="crash"&&<div style={{textAlign:"center",padding:"60px 20px"}}>
          <div style={{fontSize:64,marginBottom:16}}>💥</div>
          <div style={{fontFamily:"'Cinzel',serif",fontSize:22,color:C.goldL,marginBottom:8}}>Crash Rooms</div>
          <div style={{fontSize:13,color:C.muted,marginBottom:28,maxWidth:380,margin:"0 auto 28px"}}>Play multiplayer crash. Create a private party for friends or jump into a public room.</div>
          <GBtn onClick={onCrash} pulse>Enter Crash Lobby →</GBtn>
        </div>}

        {tab==="solo"&&<div>
          {partyId&&<div style={{background:"#1a1000",border:`1px solid ${C.gold}30`,borderRadius:10,padding:"10px 16px",marginBottom:14,display:"flex",alignItems:"center",gap:10}}>
            <span style={{fontSize:12,color:C.goldL}}>🎉 In party: <strong>{partyCode}</strong></span>
            <button onClick={leaveParty} style={{fontSize:10,padding:"3px 8px",borderRadius:6,cursor:"pointer",background:"transparent",border:`1px solid ${C.border}`,color:C.muted,fontFamily:"inherit",marginLeft:"auto"}}>Leave Party</button>
          </div>}
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:14}}>
            <div style={{fontSize:10,letterSpacing:4,color:C.muted}}>SOLO GAMES</div>
            {!partyId?<GBtn sm outline onClick={onSoloParty}>🎉 Create Party</GBtn>
              :<span style={{fontSize:11,color:C.greenL}}>● Party active</span>}
          </div>
          <div style={{display:"flex",flexDirection:"column",gap:10}}>
            {GAMES.map(g=><button key={g.id} onClick={()=>setSoloGame(g.id)} className="hover-card" style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:12,padding:"16px 20px",display:"flex",alignItems:"center",gap:16,cursor:"pointer",textAlign:"left",color:C.text}}><div style={{fontSize:34}}>{g.icon}</div><div style={{flex:1}}><div style={{fontFamily:"'Cinzel',serif",fontSize:14,color:C.goldL,marginBottom:3}}>{g.name}</div><div style={{fontSize:11,color:C.muted}}>{g.desc}</div></div><div style={{color:C.gold,fontSize:20}}>›</div></button>)}
          </div>
        </div>}

        {tab==="shop"&&<ShopTab user={user} onPurchase={handleWin}/>}

        {tab==="board"&&<div style={{maxWidth:500}}>
          <div style={{fontFamily:"'Cinzel',serif",fontSize:13,color:C.gold,letterSpacing:3,marginBottom:16}}>🏆 LEADERBOARD</div>
          {leaderboard.map((p,i)=><div key={p.username} style={{background:p.username===user.username?"#1a1308":C.panel,border:`1px solid ${p.username===user.username?C.gold+"50":C.border}`,borderRadius:10,padding:"12px 16px",marginBottom:8,display:"flex",alignItems:"center",gap:12}}>
            <div style={{width:26,height:26,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,background:i===0?"#c9a84c":i===1?"#909090":i===2?"#8b4513":"#1a1308",color:i<3?"#000":C.muted,flexShrink:0}}>{i+1}</div>
            <div style={{flex:1}}><div style={{fontSize:13,fontWeight:700,color:p.username===user.username?C.goldL:C.text}}>{p.displayName} {p.username===user.username&&"✦"}</div><div style={{fontSize:10,color:C.muted}}>{p.gamesPlayed||0} games · won {fmt(p.totalWon||0)}</div></div>
            <div style={{fontSize:14,fontWeight:700,color:p.balance>=1000?C.greenL:p.balance>=500?C.gold:C.red}}>{fmt(p.balance)}</div>
          </div>)}
          {leaderboard.length===0&&<div style={{textAlign:"center",padding:40,color:C.muted}}>No players yet — be the first!</div>}
        </div>}
      </div>
    </div>
  )
}

// ─── LAN MULTIPLAYER SCREEN ───────────────────────────────────────────────────
function LANScreen({onBack}) {
  const [mode,setMode]=useState(null) // "host"|"join"
  const [hostIP,setHostIP]=useState("")
  const [joinIP,setJoinIP]=useState("")
  const [status,setStatus]=useState(null) // {text, ok}
  const [myIP,setMyIP]=useState("")
  const [copied,setCopied]=useState(false)
  const isElectron = !!window.LAN

  useEffect(()=>{
    if(!window.LAN) return
    window.LAN.status().then(s=>setMyIP(s.ip)).catch(()=>{})
    window.LAN.onDisconnect(()=>setStatus({text:"❌ Disconnected from host.",ok:false}))
    window.LAN.onMessage(lanApplyIncoming)
    return()=>window.LAN.removeAllListeners()
  },[])

  const startHost=async()=>{
    setStatus({text:"Starting server…",ok:null})
    try {
      const res=await window.LAN.host()
      setHostIP(res.ip)
      setStatus({text:`✅ Hosting on ${res.ip}:${res.port} — share your IP with friends!`,ok:true})
    } catch(e) {
      setStatus({text:"❌ Failed to start: "+e.message,ok:false})
    }
  }

  const doJoin=async()=>{
    if(!joinIP.trim()) return
    setStatus({text:"Connecting…",ok:null})
    try {
      await window.LAN.join(joinIP.trim())
      window.LAN.onMessage(lanApplyIncoming)
      setStatus({text:`✅ Connected to ${joinIP.trim()}! Game state will sync automatically.`,ok:true})
    } catch(e) {
      setStatus({text:"❌ Could not connect: "+e.message,ok:false})
    }
  }

  const copyIP=()=>{
    try{navigator.clipboard.writeText(hostIP)}catch{}
    setCopied(true);setTimeout(()=>setCopied(false),2000)
  }

  const disconnect=()=>{
    window.LAN?.disconnect()
    setMode(null);setStatus(null);setHostIP("")
  }

  if(!isElectron) return(
    <div style={{minHeight:"100vh",background:C.bg,color:C.text,display:"flex",flexDirection:"column"}}>
      <div style={{borderBottom:`1px solid ${C.border}`,background:"#0a080090",padding:"12px 20px",display:"flex",alignItems:"center",gap:12,backdropFilter:"blur(12px)"}}>
        <button onClick={onBack} style={{background:"transparent",border:`1px solid ${C.border}`,color:C.gold,borderRadius:8,padding:"6px 12px",cursor:"pointer",fontSize:12,fontFamily:"inherit"}}>← Back</button>
        <span style={{fontFamily:"'Cinzel',serif",fontSize:14,color:C.gold}}>📡 LAN Multiplayer</span>
      </div>
      <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",padding:"40px 20px",textAlign:"center"}}>
        <div>
          <div style={{fontSize:64,marginBottom:20}}>📡</div>
          <div style={{fontFamily:"'Cinzel',serif",fontSize:20,color:C.goldL,marginBottom:12}}>LAN Multiplayer</div>
          <div style={{fontSize:13,color:C.muted,marginBottom:20,lineHeight:1.8,maxWidth:380}}>
            LAN multiplayer requires the <span style={{color:C.gold}}>desktop app (EXE/DMG)</span>.<br/>
            It's not available in the browser version.<br/><br/>
            Download the desktop build and open it on each device — make sure everyone is on the <span style={{color:C.gold}}>same WiFi network</span>.
          </div>
        </div>
      </div>
    </div>
  )

  return(
    <div style={{minHeight:"100vh",background:C.bg,color:C.text,display:"flex",flexDirection:"column"}}>
      <div style={{borderBottom:`1px solid ${C.border}`,background:"#0a080090",padding:"12px 20px",display:"flex",alignItems:"center",gap:12,backdropFilter:"blur(12px)"}}>
        <button onClick={onBack} style={{background:"transparent",border:`1px solid ${C.border}`,color:C.gold,borderRadius:8,padding:"6px 12px",cursor:"pointer",fontSize:12,fontFamily:"inherit"}}>← Back</button>
        <span style={{fontFamily:"'Cinzel',serif",fontSize:14,color:C.gold}}>📡 LAN Multiplayer</span>
        {myIP&&<span style={{fontSize:11,color:C.muted,marginLeft:"auto"}}>Your IP: <span style={{color:C.goldL,fontFamily:"monospace"}}>{myIP}</span></span>}
      </div>
      <div style={{maxWidth:520,margin:"0 auto",padding:"28px 20px",width:"100%"}}>
        <div style={{fontSize:12,color:C.muted,marginBottom:20,lineHeight:1.8}}>
          Play with friends on the <span style={{color:C.goldL}}>same WiFi</span>. One person hosts, the rest join. All game state syncs automatically — rooms, bets, balances, everything.
        </div>

        {!mode&&<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:14}}>
          <button onClick={()=>{setMode("host");startHost()}} className="hover-card" style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:14,padding:"24px",cursor:"pointer",textAlign:"center",color:C.text}}>
            <div style={{fontSize:44,marginBottom:10}}>🖥️</div>
            <div style={{fontFamily:"'Cinzel',serif",fontSize:15,color:C.goldL,marginBottom:6}}>Host</div>
            <div style={{fontSize:12,color:C.muted}}>Start a session. Share your IP with friends.</div>
          </button>
          <button onClick={()=>setMode("join")} className="hover-card" style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:14,padding:"24px",cursor:"pointer",textAlign:"center",color:C.text}}>
            <div style={{fontSize:44,marginBottom:10}}>📱</div>
            <div style={{fontFamily:"'Cinzel',serif",fontSize:15,color:C.goldL,marginBottom:6}}>Join</div>
            <div style={{fontSize:12,color:C.muted}}>Enter the host's IP address to connect.</div>
          </button>
        </div>}

        {mode==="host"&&<div>
          <div style={{fontFamily:"'Cinzel',serif",fontSize:13,color:C.gold,marginBottom:14}}>🖥️ YOU ARE THE HOST</div>
          <div style={{background:C.panel,border:`1px solid ${C.border}`,borderRadius:12,padding:"20px",marginBottom:16}}>
            <div style={{fontSize:10,color:C.muted,letterSpacing:2,marginBottom:8}}>YOUR LOCAL IP</div>
            <div style={{display:"flex",gap:10,alignItems:"center"}}>
              <div style={{fontFamily:"monospace",fontSize:28,fontWeight:700,color:C.goldL,flex:1}}>{hostIP||"…"}</div>
              {hostIP&&<button onClick={copyIP} style={{padding:"8px 16px",borderRadius:8,background:`${C.gold}20`,border:`1px solid ${C.gold}50`,color:C.gold,cursor:"pointer",fontFamily:"inherit",fontWeight:700,fontSize:12}}>{copied?"✓ Copied":"Copy"}</button>}
            </div>
          </div>
          <div style={{fontSize:13,color:C.muted,marginBottom:20,lineHeight:1.7}}>
            Tell your friends to open the game on their device, click <strong style={{color:C.gold}}>LAN → Join</strong>, and enter <strong style={{color:C.goldL}}>{hostIP||"your IP"}</strong>.<br/>
            Make sure everyone is on the same WiFi network. Works between Windows and Mac.
          </div>
          <GBtn onClick={disconnect} outline danger>Disconnect</GBtn>
        </div>}

        {mode==="join"&&<div>
          <div style={{fontFamily:"'Cinzel',serif",fontSize:13,color:C.gold,marginBottom:14}}>📱 JOIN A SESSION</div>
          <div style={{marginBottom:14}}>
            <div style={{fontSize:10,color:C.muted,letterSpacing:2,marginBottom:7}}>HOST'S IP ADDRESS</div>
            <Inp value={joinIP} onChange={e=>setJoinIP(e.target.value)} placeholder="192.168.x.x" onKeyDown={e=>e.key==="Enter"&&doJoin()} style={{fontFamily:"monospace",fontSize:20,letterSpacing:2}}/>
          </div>
          <div style={{display:"flex",gap:10}}>
            <GBtn onClick={doJoin} disabled={!joinIP.trim()} full pulse>📡 Connect</GBtn>
            <GBtn onClick={disconnect} outline>Disconnect</GBtn>
          </div>
        </div>}

        {status&&<div style={{marginTop:18,padding:"12px 16px",borderRadius:10,background:status.ok===true?"#0a1a0a":status.ok===false?"#2a0808":"#1a1000",border:`1px solid ${status.ok===true?C.green+"60":status.ok===false?"#c0392b30":C.gold+"30"}`,fontSize:13,color:status.ok===true?C.greenL:status.ok===false?"#e74c3c":C.gold,animation:"popIn 0.3s ease"}}>
          {status.text}
        </div>}

        <div style={{marginTop:28,padding:"14px 16px",borderRadius:10,background:"#1a1000",border:`1px solid ${C.gold}20`,fontSize:12,color:C.muted,lineHeight:1.8}}>
          <strong style={{color:C.gold}}>How it works:</strong><br/>
          • Host runs a server on port 4444<br/>
          • Joiners connect via local IP (e.g. 192.168.1.5)<br/>
          • All game data syncs in real time across devices<br/>
          • Works Mac ↔ Windows as long as on same network<br/>
          • Firewall? Allow port 4444 for the app
        </div>
      </div>
    </div>
  )
}

// ─── ROOT ─────────────────────────────────────────────────────────────────────
export default function App() {
  const [screen,setScreen]=useState("loading")
  const [user,setUser]=useState(null)
  const [roomId,setRoomId]=useState(null)
  const [partyId,setPartyId]=useState(null)
  const [partyCode,setPartyCode]=useState(null)

  useEffect(()=>{
    const sess=getSession()
    if(sess){const users=getUsers();const u=users[sess.username];if(u){setUser({username:sess.username,...u});setScreen("lobby");return;}}
    setScreen("home")
  },[])

  const login=u=>{setUser(u);setScreen("lobby")}
  const logout=()=>{clearSession();setUser(null);setScreen("home")}
  const joinRoom=id=>{setRoomId(id);setScreen("crash")}
  const leaveRoom=()=>{setRoomId(null);setScreen("rooms")}
  const balChange=nb=>{setUser(u=>({...u,balance:nb}))}

  const joinSoloParty=(id,code)=>{
    setPartyId(id); setPartyCode(code); setScreen("lobby")
  }

  if(screen==="loading") return<div style={{minHeight:"100vh",background:C.bg,display:"flex",alignItems:"center",justifyContent:"center"}}><div style={{textAlign:"center"}}><div style={{fontFamily:"'Cinzel Decorative',serif",fontSize:28,color:C.gold,textShadow:`0 0 40px ${C.gold}60`,marginBottom:20}}>♠ Royal Flush</div><div style={{width:36,height:36,border:`3px solid ${C.gold}25`,borderTop:`3px solid ${C.gold}`,borderRadius:"50%",animation:"spin 1s linear infinite",margin:"0 auto"}}/></div></div>

  return<>
    <style>{CSS}</style>
    {screen==="home"&&<HomeScreen onLogin={login}/>}
    {screen==="lobby"&&user&&<Lobby user={user} onCrash={()=>setScreen("rooms")} onLogout={logout} onSoloParty={()=>setScreen("soloparty")} onLAN={()=>setScreen("lan")} partyId={partyId} partyCode={partyCode}/>}
    {screen==="lan"&&<LANScreen onBack={()=>setScreen("lobby")}/>}
    {screen==="soloparty"&&user&&<SoloPartyBrowser user={user} onJoin={joinSoloParty} onBack={()=>setScreen("lobby")}/>}
    {screen==="rooms"&&user&&<RoomBrowser user={user} onJoin={joinRoom} onBack={()=>setScreen("lobby")}/>}
    {screen==="crash"&&user&&roomId&&<CrashRoom user={user} roomId={roomId} onBack={leaveRoom} onBalChange={balChange}/>}
  </>
}
