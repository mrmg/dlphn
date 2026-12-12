import{t as me}from"./analytics-DmL2P-Rj.js";import{i as ge,a as he,g as T,h as ye,c as pe,q as ue,o as fe,e as we,b as be,d as xe}from"./firebase-Cp5yxk_W.js";const Ce={apiKey:"AIzaSyD-35jua6EQ5md0fL1f7Bd4nnpz2wKXlUU",authDomain:"dolphin-thursday.firebaseapp.com",projectId:"dolphin-thursday",storageBucket:"dolphin-thursday.firebasestorage.app",messagingSenderId:"885293763604",appId:"1:885293763604:web:5f87d5cfcce0a43c33eb01"},z=ge(Ce),L=he(z);T(z);function d(u,h={}){const{image_url:g,error_message:f,...m}=h;me(u,m)}document.addEventListener("DOMContentLoaded",()=>{const u=document.getElementById("loading"),h=document.getElementById("error"),g=document.getElementById("gallery"),f=document.getElementById("emptyGallery"),m=document.getElementById("imageModal"),_=document.getElementById("modalImage"),O=document.getElementById("modalPrompt"),R=document.querySelector(".close-button"),U=document.getElementById("recreateBtn"),H=document.getElementById("printBtn"),q=document.getElementById("downloadBtn"),j=document.getElementById("shareBtn"),B=document.getElementById("deleteBtn"),w=document.getElementById("prevModalBtn"),b=document.getElementById("nextModalBtn"),J=document.getElementById("pagination"),k=document.getElementById("prevBtn"),S=document.getElementById("nextBtn"),K=document.getElementById("pageInfo"),D=document.getElementById("currentGalleryName");let r=[],t=null,s=-1,x=[],c="choose";const y=8;async function Q(){try{const e=localStorage.getItem("horrid_galleries");e?x=JSON.parse(e):(x=[{id:"choose",name:"CHOOSE",created:new Date().toISOString()},{id:"default",name:"Default",created:new Date().toISOString()},{id:"monster",name:"Monster",created:new Date().toISOString()}],localStorage.setItem("horrid_galleries",JSON.stringify(x))),await W(),updateGallerySelectors()}catch(e){console.error("Error loading galleries:",e)}}async function W(){try{const e=await be(xe(L,"settings","currentGallery"));e.exists()?c=e.data().galleryId||"choose":c="choose",N()}catch(e){console.error("Error loading current gallery:",e),c="choose",N()}}function N(){if(c==="choose")D.textContent="CHOOSE";else{const e=x.find(a=>a.id===c);D.textContent=e?e.name:c.toUpperCase()}}let l=1,C=1;async function Y(){try{ie(),se();const e=pe(L,"characterQueries"),a=ue(e,fe("timestamp","desc")),i=await we(a);if(r=[],i.forEach(o=>{const n=o.data();n.status==="completed"&&n.imageUrl&&(c==="choose"||c==="default"&&(!n.gallery||n.gallery==="default")||c==="monster"&&n.gallery==="monster"||c!=="default"&&c!=="monster"&&n.gallery===c)&&r.push({id:o.id,...n})}),A(),r.length===0)$();else{p();const n=new URLSearchParams(window.location.search).get("view");if(n){const G=r.find(I=>I.id===n);if(G){const I=r.findIndex(de=>de.id===n);I!==-1&&(l=Math.floor(I/y)+1,p()),setTimeout(()=>{v(G)},500)}}}}catch(e){console.error("Error loading characters:",e),A(),le("Failed to load characters. Please try again!")}}function p(){g.innerHTML="",C=Math.ceil(r.length/y);const e=(l-1)*y,a=e+y;r.slice(e,a).forEach(o=>{const n=ee(o);g.appendChild(n)}),X(),g.style.display="grid",f.style.display="none",J.style.display=r.length>y?"flex":"none"}function X(){K.textContent=`Page ${l} of ${C}`,k.disabled=l===1,S.disabled=l===C}function V(){l>1&&(l--,p(),d("character_gallery_pagination",{action:"previous",page:l,event_category:"gallery_actions"}))}function Z(){l<C&&(l++,p(),d("character_gallery_pagination",{action:"next",page:l,event_category:"gallery_actions"}))}function ee(e){const a=document.createElement("div");a.className="character-card",a.onclick=()=>v(e);const i=document.createElement("img");i.src=e.imageUrl,i.alt="Character Image",i.className="character-image",i.loading="lazy";const o=document.createElement("div");return o.className="character-creator",o.style.textAlign="center",o.style.fontSize="1.2em",o.style.fontWeight="bold",o.innerHTML=`<div style="color: #2196F3;">Created by:</div><div style="color: #F44336; font-size: 1.5em">${e.creatorName||"Anonymous"}</div>`,a.appendChild(i),a.appendChild(o),a}function v(e){t=e,s=r.findIndex(o=>o.id===e.id),_.src=e.imageUrl,_.alt="Character Image",O.textContent=e.characterDescription||"No description available",d("character_gallery_view",{character_id:e.id,has_creator_name:!!e.creatorName,event_category:"gallery_actions"});const a=document.querySelector(".modal-prompt-label");e.creatorName&&e.creatorName!=="Anonymous"?a.textContent=`${e.creatorName}`:a.textContent="Anonymous",B.style.display="none",te(),m.style.display="block",document.body.style.overflow="hidden";const i=`${window.location.pathname}?view=${e.id}`;window.history.pushState({},"",i)}function E(){m.style.display="none",document.body.style.overflow="auto",t=null,s=-1;const e=new URL(window.location);e.searchParams.delete("view"),window.history.pushState({},"",e)}function te(){if(s===-1){w.disabled=!0,b.disabled=!0;return}w.disabled=s===0,b.disabled=s===r.length-1}function P(){if(s>0){const e=r[s-1];v(e),d("character_gallery_navigate",{direction:"previous",character_id:e.id,event_category:"gallery_actions"})}}function M(){if(s<r.length-1){const e=r[s+1];v(e),d("character_gallery_navigate",{direction:"next",character_id:e.id,event_category:"gallery_actions"})}}function ae(){if(t&&t.characterDescription){const e=t.characterDescription;localStorage.setItem("characterDescription",e),localStorage.setItem("recreateMode","true"),window.location.href="/horrid"}}function re(){if(t){const e=window.open("","_blank"),a=`
                <!DOCTYPE html>
                <html>
                <head>
                    <title>Character Print - ${t.characterDescription}</title>
                    <style>
                        body {
                            font-family: 'Dacherry', sans-serif;
                            margin: 0;
                            padding: 20px;
                            background-color: white;
                            text-align: center;
                        }
                        .character-container {
                            max-width: 600px;
                            margin: 0 auto;
                        }
                        .character-image {
                            width: 100%;
                            max-width: 500px;
                            height: auto;
                            border: 6px solid #000;
                            border-radius: 20px;
                            margin: 20px 0;
                            box-shadow: 0 8px 0 #000;
                        }
                        .character-prompt {
                            background-color: #FFF3E0;
                            border: 4px solid #FF9800;
                            border-radius: 20px;
                            padding: 30px;
                            margin: 20px 0;
                            font-size: 1.5em;
                            font-weight: normal;
                            color: #E65100;
                            position: relative;
                            text-align: center;
                        }
                        .character-prompt::before {
                            content: '"';
                            font-size: 4em;
                            color: #FF9800;
                            position: absolute;
                            top: -20px;
                            left: 30px;
                        }
                        .character-prompt::after {
                            content: '"';
                            font-size: 4em;
                            color: #FF9800;
                            position: absolute;
                            bottom: -30px;
                            right: 30px;
                        }
                        .character-title {
                            color: #2196F3;
                            font-size: 2.5em;
                            font-weight: normal;
                            text-shadow: 3px 3px 0 #000;
                            margin-bottom: 20px;
                        }
                        .character-subtitle {
                            color: #9C27B0;
                            font-size: 1.2em;
                            font-weight: normal;
                            text-shadow: 1px 1px 0 #000;
                            margin-bottom: 30px;
                        }
                        @media print {
                            body { margin: 0; padding: 10px; }
                            .character-container { max-width: 100%; }
                        }
                    </style>
                </head>
                <body>
                    <div class="character-container">
                        <h1 class="character-title">HORRIBLE HENRY'S CHARACTER</h1>
                        <p class="character-subtitle">Created by: ${t.creatorName||"Anonymous"}</p>
                        <img src="${t.imageUrl}" alt="Character Image" class="character-image">
                        <div class="character-prompt">${t.characterDescription}</div>
                    </div>
                </body>
                </html>
            `;e.document.write(a),e.document.close(),e.focus(),e.print()}}function oe(){if(t){const e=document.createElement("a");e.href=t.imageUrl,e.download=`horrible-henry-character-${t.id}.png`,document.body.appendChild(e),e.click(),document.body.removeChild(e)}}function ne(){if(t){const e=`${window.location.origin}/horrid/gallery?view=${t.id}`;navigator.share?navigator.share({title:"Check out this amazing character!",text:`Created by ${t.creatorName||"Anonymous"}: "${t.characterDescription}"`,url:e}).catch(a=>{console.log("Error sharing:",a),F(e)}):F(e),d("character_gallery_share",{character_id:t.id,event_category:"gallery_actions"})}}function F(e){navigator.clipboard.writeText(e).then(()=>{alert("Link copied to clipboard! Share it with others to view this character directly.")}).catch(()=>{prompt("Copy this link to share the character:",e)})}async function ce(){if(t&&confirm("Are you sure you want to delete this character? This action cannot be undone!"))try{d("character_gallery_delete_start",{character_id:t.id,event_category:"gallery_actions"});const e=T();await ye(e,"deleteCharacter")({characterId:t.id}),d("character_gallery_delete_success",{character_id:t.id,event_category:"gallery_actions"}),r=r.filter(i=>i.id!==t.id),r.length===0?$():p(),E(),console.log("Character deleted successfully!")}catch(e){console.error("Error deleting character:",e)}}R.onclick=E,U.onclick=ae,H.onclick=re,q.onclick=oe,j.onclick=ne,B.onclick=ce,w.onclick=P,b.onclick=M,k.onclick=V,S.onclick=Z,m.onclick=e=>{e.target===m&&E()},document.addEventListener("keydown",e=>{m.style.display==="block"&&(e.key==="Escape"?E():e.key==="ArrowLeft"&&!w.disabled?P():e.key==="ArrowRight"&&!b.disabled&&M())});function ie(){u.style.display="block",g.style.display="none",f.style.display="none"}function A(){u.style.display="none"}function le(e){h.textContent=e,h.style.display="block"}function se(){h.style.display="none"}function $(){f.style.display="block",g.style.display="none"}localStorage.getItem("recreateMode")==="true"&&localStorage.removeItem("recreateMode"),Q(),Y()});
