import"./analytics-DmL2P-Rj.js";import{mount as r}from"./fuzzy-quiz-C3fyxWdY.js";import"./emoji-quiz-CcqTBlwF.js";/* empty css                   */const i=Date.UTC(2026,11,20,0,0),a="/fuzzy-films/p/",c=document.getElementById("quiz"),n=document.getElementById("back");new URLSearchParams(location.search).has("reception")&&(n.href="/?reception",n.textContent="◀ This week");async function o(){try{const e=await fetch(`${a}posters.json`,{cache:"no-cache"});if(!e.ok)return[];const s=await e.json();return Array.isArray(s)?s.filter(t=>t&&/^[a-z0-9]+\.(jpg|webp)$/.test(t.f)&&typeof t.id=="string").map(t=>({type:"image",caption:t.id,url:`${a}${t.f}`})):[]}catch{return[]}}if(Date.now()>=i)o().then(e=>r(c,{day:0,items:e}));else{const e=document.createElement("div");e.className="cq",e.innerHTML=`<div class="cq-card eq-soon">
    <p class="cq-kicker">Christmas game</p>
    <h1 class="cq-title">Fuzzy Films</h1>
    <div class="fz-demo" aria-hidden="true">${"<i></i>".repeat(20)}</div>
    <p class="cq-lede">Film posters that start as big fuzzy blocks and get sharper. The game opens on Sunday 20 December.</p>
  </div>`,c.append(e)}
