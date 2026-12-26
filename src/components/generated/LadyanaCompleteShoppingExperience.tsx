import {VariantPicker} from '../VariantStock';
import {options,remaining,refreshBag} from '../../inventory';
import React, { useState, useEffect, useRef } from 'react';
import { Search, Heart, ShoppingBag, User, ArrowRight, X, Plus, Minus, Check, Truck, ShieldCheck, Package, Menu, ChevronRight, SlidersHorizontal, Star } from 'lucide-react';
import './Ladyana.css';
import {PhotoZoom} from '../PhotoZoom';
import {ResponsiveImage} from '../ResponsiveImage';
import {CARD_SIZES,DETAIL_SIZES,CATEGORY_SIZES} from '../../imageVariants';
import {supabase} from '../../supabase';
import {orderProducts} from '../../productOrder';
import {CustomerAccount} from './CustomerAccount';
import {Checkout,MyOrders,WHATSAPP} from '../Checkout';
import {ContactLink} from '../ContactLink';
const money = (n: number) => '৳ ' + n.toLocaleString();
function ProductPrice({price,comparePrice}:{price:number;comparePrice?:number|null}){
 const selling=Number(price), regular=Number(comparePrice);
 const discount=Number.isFinite(selling)&&Number.isFinite(regular)&&selling>0&&regular>selling?(regular-selling)/regular*100:0;
 const formatted=discount>0&&discount<0.1?'<0.1':discount>99.9?'>99.9':Number(discount.toFixed(1)).toString();
 return <span className="product-price"><span className="current-price">{money(selling)}</span>{discount>0&&<><del className="old-price">{money(regular)}</del><span className="discount-percent">({formatted}% OFF)</span></>}</span>;
}
function Art({
  p,
  hero = false, sizes = CARD_SIZES, eager = false
}: {
  p: any;
  hero?: boolean;
  sizes?: string; eager?: boolean;
}) {
  if(p.image_url)return <ResponsiveImage className="product-photo" src={p.image_url} alt={p.name} sizes={sizes} loading={eager?"eager":"lazy"}/>;
  return <svg className={'product-art ' + (hero ? 'hero-art' : '')} viewBox="0 0 400 350" role="img" aria-label={p.name}><defs><linearGradient id={'g' + p.id} x1="0" y1="0" x2="1" y2="1"><stop stopColor={p.color} /><stop offset="1" stopColor={p.type === 'shoe' ? '#776456' : '#42291e'} /></linearGradient><filter id={'s' + p.id}><feDropShadow dx="0" dy="16" stdDeviation="12" floodOpacity=".18" /></filter></defs><ellipse cx="200" cy="297" rx="125" ry="15" fill="#9e7d62" opacity=".13" />{p.type === 'bag' ? <g filter={'url(#s' + p.id + ')'}><path d="M132 130 C132 18 267 18 267 130" fill="none" stroke={p.color} strokeWidth="15" /><path d="M137 130 C137 32 262 32 262 130" fill="none" stroke="#efd3a5" strokeWidth="2" /><path d="M96 122 Q200 105 303 122 L320 276 Q200 307 80 276Z" fill={'url(#g' + p.id + ')'} /><path d="M100 131 Q200 159 300 131 L286 196 Q200 225 112 196Z" fill={p.color} /><path d="M101 133 Q200 158 298 133" fill="none" stroke="#e6c59b" strokeWidth="1" /><rect x="187" y="190" width="28" height="30" rx="5" fill="#d9ba7e" /><path d="M194 199h14v13h-14z" fill="#805b37" /><text x="200" y="254" textAnchor="middle" fill="#e9cfab" fontSize="10" letterSpacing="5">LADYANA</text></g> : p.type === 'shoe' ? <g filter={'url(#s' + p.id + ')'} transform="rotate(-18 200 200)"><path d="M65 245 C80 200 205 203 292 113 Q332 84 346 123 Q357 185 268 252 Q141 305 65 267Z" fill="#b59875" /><path d="M66 238 Q165 195 286 111 Q322 95 330 122 Q305 173 254 201 Q149 270 67 257Z" fill={p.color} /><path d="M122 219 Q142 146 186 178 L226 207 L196 228 Q157 192 146 240Z" fill={p.color} stroke="#e6cdae" strokeWidth="5" /><path d="M238 165l29-43 21 14-24 45z" fill={p.color} stroke="#d9b774" strokeWidth="4" /><circle cx="170" cy="202" r="9" fill="#e5c685" /></g> : p.type === 'clutch' ? <g filter={'url(#s' + p.id + ')'}><rect x="75" y="132" width="250" height="140" rx="35" fill={p.color} /><path d="M80 150L200 220 320 150" fill="none" stroke="#c5a36c" strokeWidth="3" /><circle cx="200" cy="206" r="13" fill="#cba76a" /></g> : <g fill="none" stroke={p.color} strokeWidth="13"><ellipse cx="145" cy="184" rx="39" ry="65" /><ellipse cx="255" cy="184" rx="39" ry="65" /><circle cx="145" cy="101" r="9" /><circle cx="255" cy="101" r="9" /></g>}</svg>;
}
export const LadyanaCompleteShoppingExperience = () => {
  const [settings,setSettings]=useState({announcement:'A little luxury, every day.',delivery_fee:70,outside_delivery_fee:150,support_email:'',homepage:{} as any});
  useEffect(()=>{supabase.from('store_settings').select('*').eq('id',1).single().then(({data})=>{if(data)setSettings(data)})},[]);
  const [products,setProducts]=useState<any[]>([]),[catalogStatus,setCatalogStatus]=useState('loading'),[user,setUser]=useState<any>(null),[wishBusy,setWishBusy]=useState(false);
  const catalogRequest=useRef(0);
  async function loadCatalog(background=false){const request=++catalogRequest.current;if(!background)setCatalogStatus('loading');const {data,error}=await supabase.from('products').select('*').eq('active',true).order('id');if(request!==catalogRequest.current)return;if(error){if(!background)setCatalogStatus('error');return}setProducts(data||[]);setCatalogStatus('ready')}
  useEffect(()=>{void loadCatalog();const refresh=()=>{if(document.visibilityState==='visible')void loadCatalog(true)};window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);const timer=window.setInterval(refresh,60000);const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>setUser(session?.user??null));supabase.auth.getSession().then(({data})=>setUser(data.session?.user??null));return()=>{++catalogRequest.current;window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);window.clearInterval(timer);subscription.unsubscribe()}},[]);
  useEffect(()=>{let cancelled=false;setWish([]);if(user)supabase.from('wishlist').select('product_id').eq('user_id',user.id).then(({data,error})=>{if(cancelled)return;if(error)notify('Could not load your saved pieces. Please try again.');else setWish((data||[]).map(r=>r.product_id))});return()=>{cancelled=true}},[user?.id]);
  const [page, setPage] = useState(new URLSearchParams(location.search).get('track')==='1'?'tracking':new URLSearchParams(location.search).get('account')==='1'?'account':'home'),
    [category, setCategory] = useState('All'),
    [query, setQuery] = useState(''),
    [sort, setSort] = useState('Featured'),
    [priceRange,setPriceRange]=useState('All prices'),
    [opened, setSelected] = useState<any>(null),
    [activePhoto, setActivePhoto] = useState<string | null>(null),
    [size, setSize] = useState('37'),
    [colour, setColour] = useState('Original'),
    [wish, setWish] = useState<number[]>([]),
    [cart, setCart] = useState<any[]>(()=>{try{const c=JSON.parse(localStorage.getItem('ladyana-bag-v1')||'[]');return Array.isArray(c)?c.filter(p=>Number.isInteger(p.id)&&Number.isInteger(p.qty)&&p.qty>0&&p.qty<=20):[]}catch{return []}}),
    [toast, setToast] = useState(''),
    [order, setOrder] = useState<any>(null),
    [faq, setFaq] = useState(''), [menuOpen,setMenuOpen] = useState(false);
  const latest = opened && products.find(p=>p.id===opened.id);
  const coverPhoto=latest?.image_url || opened?.image_url;
  const selected=opened && (latest ? {...latest,image_url:activePhoto ?? coverPhoto} : {...opened,image_url:activePhoto ?? coverPhoto,stock:0});
  // Keep the cover and gallery list independent of the currently displayed photo.
  const galleryPhotos=opened ? Array.from(new Set<string>([coverPhoto,...(selected?.images || []),activePhoto].filter(Boolean))) : [];
  const changeOption=({colour,size}:{colour:string;size:string})=>{setColour(colour);setSize(size)};
  const findProduct=(item:any)=>products.find(p=>p.id===item.id);
  const bagConflict=catalogStatus==='ready' && cart.some(item=>{
    const p=findProduct(item);
    return !p || remaining(p,cart,item.colour,item.size)<0;
  });
  const room=(item:any)=>item.qty<20 && remaining(findProduct(item),cart,item.colour,item.size)>0;
  const [zoomPhoto,setZoomPhoto]=useState<{src:string;name:string}|null>(null);
  useEffect(()=>{try{localStorage.setItem('ladyana-bag-v1',JSON.stringify(cart))}catch{}},[cart]);
  const notify = (s: string) => {
    setToast(s);
    setTimeout(() => setToast(''), 3000);
  };
  const go = (s: string, c = 'All') => {
    setPage(s);
    setMenuOpen(false);
    setCategory(c);
    setQuery('');
    setPriceRange('All prices');
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };
  const toggle = async(id:number)=>{if(!user){notify('Sign in to save your favourites.');go('account');return}if(wishBusy)return;setWishBusy(true);const saved=wish.includes(id);const {error}=saved?await supabase.from('wishlist').delete().eq('user_id',user.id).eq('product_id',id):await supabase.from('wishlist').insert({user_id:user.id,product_id:id});if(error)notify('Could not save this change. Please try again.');else setWish(w=>saved?w.filter(x=>x!==id):[...w,id]);setWishBusy(false)};
  const openCartOptions = (product: any) => {
    setSelected(product);
    setActivePhoto(null);
    changeOption(options(product));
  };
  // Homepage uses active catalogue records, prioritising in-stock and recent pieces.
  const home = settings.homepage || {};
  const homeProducts = (cat: string) => {
    const available=products.filter(p=>p.cat===cat&&p.image_url);
    const items=Array.isArray(home.productOrder)&&home.productOrder.length?orderProducts(available,home.productOrder):available.sort((a,b)=>Number(b.stock>0)-Number(a.stock>0)||Number(b.id)-Number(a.id));
    const ids=home.featured?.[cat];
    if(Array.isArray(ids)&&ids.length) return ids.map(id=>items.find(p=>p.id===Number(id))).filter(Boolean).slice(0,12);
    return items.slice(0,4);
  };
  const visible=(key:string)=>home.hidden?.[key]!==true;
  const coverFor=(cat:string)=>{const custom=home.covers?.[cat];const p=products.find(p=>p.cat===cat&&p.id===Number(custom?.productId));if(custom?.productId&&!p)return homeProducts(cat)[0]?.image_url;return custom?.image||p?.image_url||homeProducts(cat)[0]?.image_url;};
  const canAddToCart = (product: any) => Boolean(product && Number.isFinite(product.price) && product.price > 0 && product.stock > 0);
  const canAddChoice=canAddToCart(selected) && remaining(selected,cart,colour,size)>0 &&
    !cart.some(x=>x.id===selected.id && x.colour===colour && x.size===size && x.qty>=20);
  const add = () => {
    if(!canAddToCart(selected)){notify('This piece is out of stock.');return}
    if(!canAddChoice){notify('You have added all available stock.');return}
    const key = cart.find(x=>x.id===selected.id && x.colour===colour && x.size===size)?.key ?? JSON.stringify([selected.id,colour,size]);
    setCart(c => c.some(x => x.key === key) ? c.map(x => x.key === key ? {
      ...x,
      qty: x.qty + 1
    } : x) : [...c, {
      ...selected,
      key,
      colour,
      size: size,
      qty: 1
    }]);
    notify('Added to your bag');
    setSelected(null);
  };
  const total = cart.reduce((a, p) => a + p.price * p.qty, 0),
    count = cart.reduce((a, p) => a + p.qty, 0);
  let shown = products.filter(p => (category === 'All' || p.cat === category) && p.name.toLowerCase().includes(query.toLowerCase()) && (priceRange==='All prices'||(priceRange==='Under ৳ 1,500'?p.price<1500:priceRange==='৳ 1,500–2,500'?p.price>=1500&&p.price<=2500:p.price>2500)) && (page !== 'wishlist' || wish.includes(p.id)));
  if (sort === 'Featured') shown = orderProducts(shown,home.productOrder);
  if (sort === 'Newest first') shown = [...shown].sort((a,b)=>b.id-a.id);
  if (sort === 'Name: A to Z') shown = [...shown].sort((a,b)=>a.name.localeCompare(b.name));
  if (sort === 'Price: low to high') shown = [...shown].sort((a, b) => a.price - b.price);
  if (sort === 'Price: high to low') shown = [...shown].sort((a, b) => b.price - a.price);
  const card = (p: any) => <article className="product" key={p.id}><div className="product-image"><span className="tag">{p.tag}</span><button className={'heart ' + (wish.includes(p.id) ? 'saved' : '')} aria-label={'Save ' + p.name} onClick={() => toggle(p.id)}><Heart size={18} fill={wish.includes(p.id) ? 'currentColor' : 'none'} /></button><button className="art-button" onClick={() => {
        openCartOptions(p);
      }}><Art p={p} /></button><button className="quick" onClick={() => openCartOptions(p)}>Discover piece <Plus size={15} /></button></div><div className="product-meta"><div><small>{p.cat} · LADYANA EDIT</small><h3><button onClick={() => openCartOptions(p)}>{p.name}</button></h3><p><ProductPrice price={p.price} comparePrice={p.compare_price}/></p><p className="stock-label">{p.stock>0?`${p.stock} available`:"Out of stock"}</p></div><span className="swatch" style={{
        background: p.color
      }} /></div>{page==='shop'&&<button className="primary full collection-add" disabled={!canAddToCart(p)} aria-label={'Add to Cart: '+p.name} onClick={()=>openCartOptions(p)}>Add to Cart <ShoppingBag size={16}/></button>}</article>;
  return <div className="ladyana">{settings.announcement&&<div className="store-announcement">{settings.announcement}</div>}<header className="store-header"><button className="menu-toggle" aria-label="Toggle menu" aria-expanded={menuOpen} onClick={()=>setMenuOpen(!menuOpen)}><Menu size={23}/></button><button className="horizontal-brand" aria-label="Ladyana home" onClick={() => go('home')}><img src="/ladyana-brand-short-dashes.webp" alt="Ladyana – Limitless Lifestyle" width="720" height="542"/></button><div className="header-tools"><button aria-label="Search" onClick={() => go('shop')}><Search size={20}/><span>Search</span></button><button aria-label="Shopping bag" onClick={() => go('cart')}><ShoppingBag size={20}/><span>Shopping bag</span><i>{count}</i></button><button aria-label="Wishlist" onClick={() => go('wishlist')}><Heart size={20}/><span>My wish list</span></button><button aria-label="Account" onClick={() => go('account')}><User size={20}/><span>Sign in</span></button></div></header><nav className={'category-nav '+(menuOpen?'is-open':'')} aria-label="Collections">{['New arrivals', 'Bags', 'Footwear', 'Dresses', 'Accessories'].map(n => <button key={n} className={page==='shop'&&category === (n==='New arrivals'?'All':n) ? 'active' : ''} onClick={() => go('shop', n === 'New arrivals' ? 'All' : n)}>{n}</button>)}<button className={page==='tracking'?'active':''} onClick={()=>go('tracking')}>Track order</button></nav>

{catalogStatus!=='ready'&&<div className="collection" role="status">{catalogStatus==='loading'?'Loading the collection…':<>We couldn’t load the collection. <button className="text-link" onClick={()=>void loadCatalog()}>Try again</button></>}</div>}
{page === 'home' && <main className="home-page">
<style>{`
.ladyana .home-page {max-width:1600px;margin:auto}
.ladyana .home-page .collection-intro{padding:32px 20px 24px}
.ladyana .home-page .collection-intro p{margin:12px auto 0;max-width:680px}
.ladyana .home-page .top-categories{padding:12px 3% 20px}
.ladyana .home-page .category-grid{gap:16px;grid-template-columns:repeat(3,minmax(0,1fr));margin-top:20px}
.ladyana .home-page .category-tile{min-width:0}
.ladyana .home-page .category-tile>div{height:auto;aspect-ratio:4/3;background:#F0EEE9;position:relative;overflow:hidden}
.ladyana .home-page .category-tile>div>img{position:absolute;inset:0;width:100%;height:100%;display:block;object-fit:cover}
.ladyana .home-page .category-tile.bag-category>div>img{object-fit:contain}
.ladyana .home-page .category-tile h3{padding:12px 0;min-height:44px}
.ladyana .home-page .photo-collection{padding:24px 3% 28px}
.ladyana .home-page .section-head{align-items:center;margin-bottom:16px}
.ladyana .home-page .section-head h2{margin:0}
.ladyana .home-page .section-head .text-link{min-height:44px;white-space:nowrap;gap:8px}
.ladyana .home-page .photo-grid{gap:20px;grid-template-columns:repeat(4,minmax(0,1fr))}
.ladyana .home-page .home-photo{width:100%;aspect-ratio:4/5;background:#F0EEE9;position:relative;overflow:hidden}
.ladyana .home-page .home-photo img{position:absolute;inset:0;width:100%;height:100%;aspect-ratio:auto;object-fit:cover;object-position:center;display:block}
.ladyana .home-page .bag-grid .home-photo img{object-fit:contain}
.ladyana .home-page .dress-grid .home-photo img{object-position:center top}
.ladyana .home-page .photo-card span{padding:9px 3px 3px;font-size:13px;line-height:1.45;overflow-wrap:anywhere}
.ladyana .home-page .home-price{display:block;font-size:12px;font-weight:600;color:#806054;padding:2px 3px 10px}
.ladyana .home-page .editorial{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px;align-items:center;margin:14px 3% 28px;padding:30px 5%;background:#F0EEE9}
.ladyana .home-page .editorial>div{display:flex;flex-direction:column;align-items:flex-start;min-width:0}
.ladyana .home-page .editorial h2{margin:12px 0;font-size:clamp(30px,4vw,48px)}
.ladyana .home-page .editorial p{margin:0 0 16px}
.ladyana .home-page .editorial .primary{display:inline-flex;align-self:flex-start;width:auto;height:auto;min-height:44px;max-height:54px;gap:18px;padding:12px 18px!important}
.ladyana .home-page .editorial .editorial-photo{width:100%;height:auto;max-height:360px;aspect-ratio:4/3;object-fit:contain;background:#F0EEE9}
.ladyana .home-page .benefits{gap:24px;flex-wrap:wrap;padding:18px 12px}
@media(max-width:900px){.ladyana .home-page .photo-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}}
@media(max-width:600px){
.ladyana .home-page .collection-intro{padding:24px 16px 18px}
.ladyana .home-page .top-categories{padding:8px 12px 12px}
.ladyana .home-page .category-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:14px}
.ladyana .home-page .category-tile>div{aspect-ratio:1/1}
.ladyana .home-page .category-tile:last-child{grid-column:1/-1}
.ladyana .home-page .category-tile:last-child>div{aspect-ratio:2/1}
.ladyana .home-page .photo-collection{padding:18px 12px 22px}
.ladyana .home-page .section-head{gap:10px;margin-bottom:10px}
.ladyana .home-page .photo-grid{gap:14px 12px}
.ladyana .home-page .photo-card span{font-size:12px}
.ladyana .home-page .editorial{grid-template-columns:minmax(0,1fr);gap:12px;padding:22px;margin:8px 12px 20px}
.ladyana .home-page .editorial .editorial-photo{max-height:240px;aspect-ratio:4/3}
.ladyana:has(.home-page) .whatsapp-float{right:12px;bottom:max(14px,env(safe-area-inset-bottom));font-size:12px;padding:10px 14px}
}
`}</style>
{visible("banner")&&<section className="style-campaign" aria-label="Ladyana Limitless Lifestyle"><h1 className="visually-hidden">Ladyana — Limitless Lifestyle</h1><ResponsiveImage sizes="100vw" style={{ display: 'block', width: '100%', height: 'auto' }} src={home.banner||"/photos/ladyana-limitless-lifestyle-cover.avif"} alt="Ladyana — Limitless Lifestyle" width="1774" height="887" fetchPriority="high" loading="eager" decoding="async"/><div className="style-campaign-action"><button className="primary" onClick={()=>go('shop')}>{home.bannerButton||"Explore the collection"} <ArrowRight size={18}/></button></div></section>}
{visible("intro")&&<section className="collection-intro"><h2>{home.introTitle||"THE EVERYDAY ELEGANCE EDIT"}</h2><p>{home.introText||"Thoughtfully chosen pieces for every version of you. Discover beautiful bags, effortless footwear and dresses that make everyday moments your own."}</p></section>}
{visible("categories")&&<section className="top-categories"><h2>{home.categoriesTitle||"TOP CATEGORIES"}</h2><div className="category-grid">{['Bags','Footwear','Dresses'].map(c=>{
const cover=coverFor(c);
return <button className={'category-tile '+(c==='Bags'?'bag-category':'')} key={c} onClick={()=>go('shop',c)}><div>{cover?<ResponsiveImage sizes={CATEGORY_SIZES} src={cover} style={c==="Dresses"?{objectPosition:"center 25%"}:undefined} alt={'Ladyana '+c} loading="lazy" decoding="async"/>:<span style={{display:'grid',placeItems:'center',height:'100%'}}>{c}</span>}</div><h3>{c}<ArrowRight size={18}/></h3></button>})}</div></section>}
{['Bags','Footwear','Dresses'].filter(visible).map(c=>{const items=homeProducts(c);return <section className="collection photo-collection" key={c}><div className="section-head"><h2>{home.sectionTitles?.[c]||c.toUpperCase()}</h2><button className="text-link" onClick={()=>go('shop',c)}>Explore {c.toLowerCase()} <ArrowRight size={17}/></button></div><div className={'photo-grid '+(c==='Bags'?'bag-grid':c==='Dresses'?'dress-grid':'')}>{items.length?items.map(p=><button className="photo-card" key={p.id} onClick={()=>openCartOptions(p)} aria-label={'View '+p.name}><div className="home-photo"><ResponsiveImage sizes={CARD_SIZES} src={p.image_url} alt={p.name}/></div><span>{p.name}</span>{Number(p.price)>0&&<small className="home-price"><ProductPrice price={p.price} comparePrice={p.compare_price}/></small>}</button>):<p>{catalogStatus==='loading'?'Loading…':'No products available in this category.'}</p>}</div></section>})}
{visible("editorial")&&<section className="editorial"><div><div className="eyebrow">{home.editorialEyebrow||"THE FINISHING TOUCH"}</div><h2>{home.editorialTitle||"Small details."}<br/><em>{home.editorialSubtitle||"Beautiful impact."}</em></h2><p>{home.editorialText||"Discover bags for everyday moments and the occasions you’ll always remember."}</p><button className="primary" onClick={()=>go('shop','Bags')}>{home.editorialButton||"Shop bags"} <ArrowRight size={18}/></button></div>{(home.editorialImage||homeProducts('Bags')[0]?.image_url)&&<ResponsiveImage sizes="(max-width: 600px) 84vw, 42vw" className="editorial-photo" src={home.editorialImage||homeProducts('Bags')[1]?.image_url||homeProducts('Bags')[0]?.image_url} alt="Ladyana bag collection" loading="lazy" decoding="async"/>}</section>}{visible("benefits")&&<div className="benefits"><span><Truck size={18}/> Delivery across Bangladesh</span><span><ShieldCheck size={18}/> Carefully selected quality</span><span><Package size={18}/> Beautifully packed</span></div>}</main>}
{(page === 'shop' || page === 'wishlist') && <main className="collection collection-page"><div className="eyebrow">HOME / {page === 'wishlist' ? 'WISHLIST' : 'THE COLLECTION'}</div><div className="section-head"><div><h1 className="page-title">{page === 'wishlist' ? 'Saved for you.' : category === 'All' ? 'The collection.' : category + '.'}</h1><p>Thoughtful pieces. Endless possibilities.</p></div><span>{shown.length} pieces</span></div><div className="shop-controls"><label className="search"><Search size={18} /><input placeholder="Find your next favourite…" value={query} onChange={e => setQuery(e.target.value)} /></label><select aria-label="Filter by price" value={priceRange} onChange={e=>setPriceRange(e.target.value)}>{['All prices','Under ৳ 1,500','৳ 1,500–2,500','Over ৳ 2,500'].map(p=><option key={p}>{p}</option>)}</select><select aria-label="Sort products" value={sort} onChange={e => setSort(e.target.value)}>{['Featured', 'Newest first', 'Price: low to high', 'Price: high to low', 'Name: A to Z'].map(s => <option key={s}>{s}</option>)}</select></div><div className="chips">{['All', 'Bags', 'Footwear', 'Dresses', 'Accessories'].map(c => <button key={c} className={category === c ? 'chosen' : ''} onClick={() => setCategory(c)}>{c}</button>)}</div>{shown.length ? <div className="product-grid">{shown.map(card)}</div> : <div className="empty"><Heart /><h2>{page === 'wishlist' ? 'Your favourites start here.' : catalogStatus==='loading'?'Loading the collection…':catalogStatus==='error'?'Collection unavailable.':'No pieces found.'}</h2><p>{page === 'wishlist' ? 'Tap the heart on a piece you love.' : 'Try another name or collection.'}</p><button className="primary" onClick={() => go('shop')}>Explore all pieces</button></div>}</main>}
{page === 'cart' && <main className="collection"><div className="eyebrow">YOUR LADYANA SELECTION</div><h1 className="page-title">The shopping bag.</h1>{cart.length ? <div className="two-col"><div>{cart.map(p => <div className="cart-row" key={p.key}><div className="mini-art"><Art p={p} sizes="120px" /></div><div className="grow"><h3>{p.name}</h3><p>{p.colour} · {p.size}</p>{bagConflict&&(!findProduct(p)||remaining(findProduct(p),cart,p.colour,p.size)<0)&&<div className="variant-error">Reduce quantity or remove this item.</div>}<strong>{money(p.price)}</strong><div className="quantity"><button aria-label="Decrease quantity" onClick={() => setCart(c => c.map(x => x.key === p.key ? {
                  ...x,
                  qty: Math.max(1, x.qty - 1)
                } : x))}><Minus size={14} /></button>{p.qty}<button aria-label="Increase quantity" disabled={!room(p)} onClick={() => setCart(c => c.map(x => x.key === p.key ? {
                  ...x,
                  qty: room(p)?x.qty+1:x.qty
                } : x))}><Plus size={14} /></button></div></div><button aria-label="Remove item" onClick={() => setCart(c => c.filter(x => x.key !== p.key))}><X size={18} /></button></div>)}</div><aside className="summary"><h2>Order summary</h2><p><span>Subtotal</span>{money(total)}</p><p><span>Delivery</span>Calculated at checkout</p><hr /><p><strong>Total</strong><strong>{money(total)}</strong></p>{bagConflict&&<p role="alert" className="variant-error">Stock changed. Check sizes and quantities before checkout.</p>}<button className="primary full" disabled={bagConflict} onClick={() => go('checkout')}>Continue to checkout <ArrowRight size={17} /></button><small>Prices and stock are checked again when you order.</small></aside></div> : <div className="empty"><ShoppingBag /><h2>A little room for something lovely.</h2><p>Your shopping bag is empty.</p><button className="primary" onClick={() => go('shop')}>Discover the collection</button></div>}</main>}
{page === 'checkout' && <Checkout stockConflict={bagConflict} cart={cart} total={total} settings={settings} user={user} onSuccess={o=>{setOrder(o);setCart([]);void loadCatalog();go('success')}} onRefresh={async()=>{const {data,error}=await supabase.from('products').select('*').eq('active',true);if(error){notify('Could not refresh the bag.');return}setProducts(data||[]);setCart(c=>refreshBag(c,data||[]));go('cart');notify('Bag refreshed. Please review your order total.')}}/>}
{page === 'success' && <main className="empty confirmation"><div className="check"><Check size={30}/></div><h1 className="page-title">Order received.</h1><p>Your order <strong>#{order?.id?.slice(0,8).toUpperCase()}</strong> has been saved.</p><p>Total: {money(order?.total||0)}. Ladyana will confirm availability and verify any bKash payment.</p><ContactLink href={WHATSAPP+'?text='+encodeURIComponent('Hello Ladyana, I placed order '+order?.id+'. Please confirm my order.')}>Contact Ladyana on WhatsApp</ContactLink><button className="text-link" onClick={()=>go('tracking')}>Track my order</button><button className="text-link" onClick={()=>go('shop')}>Continue shopping</button></main>}
{page === 'tracking' && <main className="collection"><h1 className="page-title">Track your order.</h1><p>See the latest order status and courier reference from Ladyana.</p>{!user&&<CustomerAccount user={user}/>}<MyOrders user={user}/></main>}
{page === 'account' && <main className="collection"><div className="eyebrow">YOUR PERSONAL LADYANA SPACE</div><h1 className="page-title">Hello, lovely.</h1><CustomerAccount user={user}/><div className="two-col"><section><MyOrders user={user}/><h2>How can we help?</h2>{['Delivery information', 'Returns & exchanges', 'Product care'].map(s => <div className="faq" key={s}><button onClick={() => setFaq(faq === s ? '' : s)}>{s}<Plus size={17} /></button>{faq === s && <p>{s === 'Delivery information' ? 'Delivery fee and estimated arrival are confirmed before purchase in the live store.' : s === 'Returns & exchanges' ? 'Contact Ladyana with your order number to request support. Final return terms will be provided before launch.' : 'Keep bags dry, wipe gently with a soft cloth, and store footwear away from direct heat.'}</p>}</div>)}</section><aside className="summary"><Heart size={25} /><h2>Your favourites</h2><p>{wish.length} pieces saved for later.</p><button className="primary full" onClick={() => go('wishlist')}>View wishlist <ArrowRight size={17} /></button><hr /><h3>Need a little guidance?</h3><p>Explore size, colour and product details before adding your favourites to the bag.</p></aside></div></main>}
<footer><div><button className="brand-logo footer-logo" aria-label="Ladyana home" onClick={() => go('home')}><img src="/ladyana-brand-short-dashes.webp" alt="Ladyana – Limitless Lifestyle" width="720" height="542"/></button></div><div><h4>EXPLORE</h4><button onClick={() => go('shop', 'Bags')}>Bags</button><button onClick={() => go('shop', 'Footwear')}>Footwear</button><button onClick={() => go('shop', 'Dresses')}>Dresses</button><button onClick={() => go('shop', 'Accessories')}>Accessories</button></div><div><h4>HERE FOR YOU</h4><a href="/admin">Store admin</a>{settings.support_email&&<ContactLink href={`mailto:${settings.support_email}`} variant="email">Contact support</ContactLink>}<button onClick={() => go('tracking')}>Track order</button><button onClick={() => go('account')}>My orders & help</button><button onClick={() => go('wishlist')}>Your wishlist</button><small>Bangladesh · BDT ৳</small></div><div className="newsletter"><h4>LET’S KEEP IN TOUCH</h4><p>Ask about sizes, colours and new arrivals.</p><ContactLink href={WHATSAPP}>Chat with Ladyana on WhatsApp</ContactLink></div><div className="footer-bottom">© 2026 Ladyana. <span>Limitless Lifestyle · Bangladesh</span></div></footer>
{selected && <div className="overlay" onClick={() => setSelected(null)}><section className="modal" role="dialog" aria-modal="true" aria-label={selected.name} onClick={e => e.stopPropagation()}><button className="close" aria-label="Close product" onClick={() => setSelected(null)}><X /></button><div className="detail-art">{selected.image_url?<button className="zoom-photo-trigger" aria-label={"Zoom photo: "+selected.name} onClick={()=>setZoomPhoto({src:selected.image_url,name:selected.name})}><Art p={selected} sizes={DETAIL_SIZES} eager/><span>Tap to zoom ⤢</span></button>:<Art p={selected} sizes={DETAIL_SIZES} eager/>}<div className="product-gallery">{galleryPhotos.map((url,index)=><button key={url} onClick={()=>setActivePhoto(url)} aria-label={`View photo ${index+1} of ${selected.name}`} aria-pressed={selected.image_url===url}><ResponsiveImage src={url} alt={selected.name} sizes="66px"/></button>)}</div></div><div className="detail-copy"><div className="eyebrow">THE LADYANA COLLECTION</div><h2>{selected.name}</h2><h3><ProductPrice price={selected.price} comparePrice={selected.compare_price}/></h3><p>{selected.description || 'An elegant finishing touch for your everyday.'}</p>{selected.variant_stock?<VariantPicker product={selected} colour={colour} size={size} change={changeOption} bag={cart}/>:<><h4>Colour — {colour}</h4><div className="chips">{(selected.colours||['Original']).map(c => <button key={c} className={colour === c ? 'chosen' : ''} onClick={() => setColour(c)}>{c}</button>)}</div>{selected.sizes?.length>0 && <><h4>Choose your size</h4><div className="chips">{(selected.sizes||['One size']).map(s => <button key={s} className={size === s ? 'chosen' : ''} onClick={() => setSize(s)}>{s}</button>)}</div></>}</>}<button className="primary full" disabled={!canAddChoice} onClick={add}>{canAddChoice?'Add to Cart':'Currently unavailable'} <ShoppingBag size={18} /></button><button className="save-detail" onClick={() => toggle(selected.id)}><Heart size={17} fill={wish.includes(selected.id) ? 'currentColor' : 'none'} />{wish.includes(selected.id) ? 'Saved to wishlist' : 'Save for later'}</button><p className="muted"><Truck size={16} /> Delivery across Bangladesh</p></div></section></div>}{zoomPhoto&&<PhotoZoom key={zoomPhoto.src} src={zoomPhoto.src} name={zoomPhoto.name} onClose={()=>setZoomPhoto(null)}/>}
{toast && <div className="toast" role="status"><Check size={17} />{toast}</div>}<ContactLink href={WHATSAPP} floating ariaLabel="Chat with Ladyana on WhatsApp">WhatsApp</ContactLink><div className="mobile-nav"><button onClick={() => go('home')}>Home</button><button onClick={() => go('shop')}>Shop</button><button onClick={() => go('account')}>Account</button><button onClick={() => go('wishlist')}>Saved</button><button onClick={() => go('cart')}>Bag ({count})</button></div></div>;
};
