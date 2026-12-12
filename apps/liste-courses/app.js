(() => {
"use strict";
const KEY="ma-liste-courses-v1";
const categories=["Fruits & légumes","Produits frais","Viande & poisson","Épicerie","Boissons","Maison","Autres"];
const $=id=>document.getElementById(id);
let items=[],filter="all";
try{const saved=JSON.parse(localStorage.getItem(KEY)||"[]");if(Array.isArray(saved))items=saved.filter(x=>x&&typeof x.name==="string")}catch{}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(items))}catch{announce("Impossible d'enregistrer les modifications.")}};
const announce=s=>$("live-region").textContent=s;
const makeId=()=>globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random().toString(16).slice(2);
function render(){
const done=items.filter(x=>x.done).length,pct=items.length?Math.round(done/items.length*100):0;
$("remaining").textContent=items.length-done;$("progress").style.width=pct+"%";$("progress-label").textContent=pct+"% terminé";$("count").textContent=items.length+(items.length>1?" articles":" article");
document.querySelectorAll("[data-filter]").forEach(b=>{const active=b.dataset.filter===filter;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active))});
const visible=items.filter(x=>filter==="all"||(filter==="todo"&&!x.done)||(filter==="done"&&x.done));$("empty").hidden=visible.length>0;$("items-list").replaceChildren();
categories.forEach(cat=>{
const group=visible.filter(x=>(categories.includes(x.category)?x.category:"Autres")===cat);if(!group.length)return;
const h=document.createElement("div");h.className="category-title";h.textContent=cat;$("items-list").append(h);
group.forEach(x=>{
const row=document.createElement("div");row.className="item"+(x.done?" done":"");
const check=document.createElement("button");check.className="check"+(x.done?" done":"");check.type="button";check.dataset.check=x.id;check.setAttribute("aria-label",x.done?"Marquer comme non acheté":"Marquer comme acheté");check.textContent=x.done?"✓":"";
const copy=document.createElement("div");copy.className="item-copy";const name=document.createElement("div");name.className="product-name";name.textContent=x.name;copy.append(name);
if(x.quantity){const q=document.createElement("div");q.className="quantity-label";q.textContent=x.quantity;copy.append(q)}
const del=document.createElement("button");del.className="delete";del.type="button";del.dataset.delete=x.id;del.setAttribute("aria-label","Supprimer "+x.name);del.textContent="✕";
row.append(check,copy,del);$("items-list").append(row);
});
});
}
$("add-form").addEventListener("submit",e=>{e.preventDefault();const name=$("new-item").value.trim();if(!name)return;items.push({id:makeId(),name,category:$("category").value,quantity:$("quantity").value.trim(),done:false});$("new-item").value="";$("quantity").value="";save();render();$("new-item").focus();announce(name+" ajouté à la liste.")});
$("items-list").addEventListener("click",e=>{const c=e.target.closest("[data-check]"),d=e.target.closest("[data-delete]");if(c){const x=items.find(i=>i.id===c.dataset.check);if(x){x.done=!x.done;announce(x.name+(x.done?" acheté.":" remis dans la liste."))}}if(d){const x=items.find(i=>i.id===d.dataset.delete);items=items.filter(i=>i.id!==d.dataset.delete);if(x)announce(x.name+" supprimé.")}save();render()});
document.querySelector(".filters").addEventListener("click",e=>{const b=e.target.closest("[data-filter]");if(b){filter=b.dataset.filter;render()}});
$("clear-done").addEventListener("click",()=>{const n=items.filter(x=>x.done).length;if(!n)return announce("Aucun article acheté à effacer.");items=items.filter(x=>!x.done);save();render();announce(n+" article(s) acheté(s) effacé(s).")});
$("reset").addEventListener("click",()=>{if(!items.length||!window.confirm("Supprimer toute la liste ?"))return;items=[];save();render();announce("La liste a été vidée.")});
render();
})();