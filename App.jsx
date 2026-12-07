import React, { useEffect, useMemo, useState } from 'react'
import { Search, SlidersHorizontal, ShoppingBag, Menu, X, Star, MessageCircle, ShieldCheck, Smartphone, Heart, LogIn, LayoutDashboard, Plus, Trash2, Pencil, LogOut, Tag, ChevronDown } from 'lucide-react'
import { supabase, whatsappNumber } from './supabase'

const demoProducts = [
  { id:'demo-1', name:'iPhone 13', brand:'Apple', storage:'128 جيجا', condition:'مستعمل', grade:'ممتاز', price:18500, old_price:19900, description:'حالة ممتازة - مثال تجريبي قابل للتعديل', image:'https://images.unsplash.com/photo-1632633173522-3c6f7b3a9d3b?auto=format&fit=crop&w=900&q=85', is_offer:true, quantity:1, active:true },
  { id:'demo-2', name:'Samsung Galaxy A54', brand:'Samsung', storage:'256 جيجا', condition:'كسر زيرو', grade:'ممتاز', price:11200, old_price:null, description:'مثال تجريبي - أضف بيانات جهازك من لوحة الإدارة', image:'https://images.unsplash.com/photo-1610945265064-0e34e5519bbf?auto=format&fit=crop&w=900&q=85', is_offer:false, quantity:1, active:true },
  { id:'demo-3', name:'iPhone 12', brand:'Apple', storage:'128 جيجا', condition:'مستعمل', grade:'جيد جدًا', price:13900, old_price:14900, description:'مثال تجريبي قابل للتعديل', image:'https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=900&q=85', is_offer:true, quantity:1, active:true }
]

const money = n => `${Number(n || 0).toLocaleString('ar-EG')} جنيه`
const emptyForm = { name:'', brand:'Apple', storage:'128 جيجا', condition:'مستعمل', grade:'ممتاز', price:'', old_price:'', description:'', image:'', is_offer:false, quantity:1, active:true }

export default function App() {
  const [products,setProducts] = useState(demoProducts)
  const [loading,setLoading] = useState(false)
  const [query,setQuery] = useState('')
  const [brand,setBrand] = useState('الكل')
  const [condition,setCondition] = useState('الكل')
  const [minPrice,setMinPrice] = useState('')
  const [maxPrice,setMaxPrice] = useState('')
  const [offersOnly,setOffersOnly] = useState(false)
  const [showAdmin,setShowAdmin] = useState(false)
  const [session,setSession] = useState(null)
  const [profile,setProfile] = useState(null)
  const [showLogin,setShowLogin] = useState(false)
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [authMessage,setAuthMessage] = useState('')
  const [form,setForm] = useState(emptyForm)
  const [editing,setEditing] = useState(null)
  const [notice,setNotice] = useState('')
  const [mobileMenu,setMobileMenu] = useState(false)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({data}) => setSession(data.session))
    const { data:{subscription} } = supabase.auth.onAuthStateChange((_event,s) => setSession(s))
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase) return
    let alive = true
    setLoading(true)
    supabase.from('products').select('*').eq('active',true).order('created_at',{ascending:false})
      .then(({data,error}) => {
        if (!alive) return
        if (!error && data) setProducts(data)
        setLoading(false)
      })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!supabase || !session?.user) { setProfile(null); return }
    supabase.from('profiles').select('*').eq('id',session.user.id).maybeSingle()
      .then(({data}) => setProfile(data))
  }, [session])

  const isAdmin = profile?.role === 'owner' || profile?.role === 'admin'
  const filtered = useMemo(() => products.filter(p => {
    const q = query.trim().toLowerCase()
    const matches = !q || [p.name,p.brand,p.storage,p.condition].some(v => String(v||'').toLowerCase().includes(q))
    return matches && (brand === 'الكل' || p.brand === brand) &&
      (condition === 'الكل' || p.condition === condition) &&
      (!minPrice || Number(p.price) >= Number(minPrice)) &&
      (!maxPrice || Number(p.price) <= Number(maxPrice)) &&
      (!offersOnly || p.is_offer)
  }),[products,query,brand,condition,minPrice,maxPrice,offersOnly])

  function orderOnWhatsApp(product) {
    const phone = whatsappNumber
    if (!phone) { setNotice('رقم واتساب المتجر غير مضبوط. أضفه في إعدادات النشر.'); return }
    const text = `مرحبًا أنس ستور، أريد الاستفسار/طلب الجهاز التالي:\n${product.name}\nالسعر: ${money(product.price)}\nالحالة: ${product.condition} - ${product.grade}\nمن فضلكم أكدوا التوفر وطريقة الدفع.`
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`,'_blank','noopener,noreferrer')
  }

  async function login(e) {
    e.preventDefault(); setAuthMessage('')
    if (!supabase) { setAuthMessage('اربط Supabase أولًا بإضافة بيانات المشروع في إعدادات Vercel.'); return }
    const {error} = await supabase.auth.signInWithPassword({email,password})
    setAuthMessage(error ? error.message : 'تم تسجيل الدخول.')
  }

  async function logout() { await supabase?.auth.signOut(); setShowAdmin(false) }

  async function saveProduct(e) {
    e.preventDefault()
    if (!supabase || !isAdmin) { setNotice('لوحة الإدارة تحتاج ربط Supabase وتعيين حساب المالك.'); return }
    const payload = {...form,price:Number(form.price),old_price:form.old_price ? Number(form.old_price) : null,quantity:Number(form.quantity)}
    const result = editing
      ? await supabase.from('products').update(payload).eq('id',editing)
      : await supabase.from('products').insert(payload)
    if (result.error) { setNotice(result.error.message); return }
    const {data} = await supabase.from('products').select('*').eq('active',true).order('created_at',{ascending:false})
    if (data) setProducts(data)
    setForm(emptyForm); setEditing(null); setNotice('تم حفظ المنتج.')
  }

  async function deleteProduct(id) {
    if (!supabase || !isAdmin || !confirm('هل تريد إخفاء هذا المنتج من المتجر؟')) return
    const {error} = await supabase.from('products').update({active:false}).eq('id',id)
    if (error) { setNotice(error.message); return }
    setProducts(p => p.filter(x => x.id !== id)); setNotice('تم إخفاء المنتج.')
  }

  function startEdit(p) { setEditing(p.id); setForm({...p,old_price:p.old_price ?? ''}); window.scrollTo({top:0,behavior:'smooth'}) }

  return <div className="app">
    <div className="topline">أنس ستور • موبايلات مستعملة وكسر زيرو • تواصل معنا على واتساب</div>
    <header className="header">
      <button className="icon-btn mobile-toggle" onClick={()=>setMobileMenu(!mobileMenu)} aria-label="القائمة">{mobileMenu?<X/>:<Menu/>}</button>
      <a className="brandmark" href="#"><span className="brand-circle">AS</span><span><b>أنس ستور</b><small>ANAS STORE</small></span></a>
      <nav className={mobileMenu?'nav open':'nav'}>
        <a href="#home" onClick={()=>setMobileMenu(false)}>الرئيسية</a><a href="#products" onClick={()=>setMobileMenu(false)}>الموبايلات</a><a href="#offers" onClick={()=>{setOffersOnly(true);setMobileMenu(false)}}>أحدث العروض</a>
      </nav>
      <div className="header-actions"><button className="outline-btn" onClick={()=>setShowLogin(true)}><LogIn size={17}/> دخول الإدارة</button><a className="bag-btn" href="#products"><ShoppingBag size={18}/><span>تصفح الأجهزة</span></a></div>
    </header>

    <main>
      <section className="hero" id="home">
        <div className="hero-copy"><span className="eyebrow"><span className="gold-dot"/> اختيارك المضمون يبدأ من هنا</span><h1>موبايلك الجديد<br/><em>بسعر يستاهل</em></h1><p>اكتشف مجموعة مختارة من الموبايلات المستعملة وكسر الزيرو، وشوف أحدث العروض المتاحة من أنس ستور.</p><div className="hero-actions"><a className="gold-btn" href="#products">اكتشف الأجهزة <span>←</span></a><a className="text-link" href="#offers">شاهد أحدث العروض</a></div><div className="trust-row"><span><ShieldCheck size={17}/> تفاصيل واضحة</span><span><MessageCircle size={17}/> تأكيد الطلب على واتساب</span></div></div>
        <div className="hero-art"><div className="halo"/><div className="hero-phone"><div className="phone-camera"/><div className="phone-screen"><span>AS</span><small>ANAS STORE</small></div></div><div className="float-card"><Tag size={17}/><span>عروض مميزة</span></div><div className="hero-caption">QUALITY • VALUE • TRUST</div></div>
      </section>

      <section className="benefits"><div><ShieldCheck/><span><b>اختيارات واضحة</b><small>شوف حالة كل جهاز</small></span></div><div><Smartphone/><span><b>أجهزة متنوعة</b><small>ماركات ومساحات مختلفة</small></span></div><div><MessageCircle/><span><b>تواصل مباشر</b><small>اتفق على التفاصيل عبر واتساب</small></span></div></section>

      <section className="section" id="offers"><div className="section-head"><div><span className="eyebrow">مختارة من أجلك</span><h2>أحدث <em>العروض</em></h2></div><button className="view-all" onClick={()=>{setOffersOnly(!offersOnly);document.getElementById('products')?.scrollIntoView({behavior:'smooth'})}}>{offersOnly?'عرض كل الأجهزة':'كل الأجهزة'} ←</button></div>
        <div className="offer-strip">{products.filter(p=>p.is_offer).slice(0,3).map(p=><div className="offer-mini" key={p.id}><span className="offer-tag">عرض خاص</span><b>{p.name}</b><span>{money(p.price)}</span></div>)}{products.every(p=>!p.is_offer)&&<p>العروض الجديدة هتظهر هنا لما المالك يضيف أجهزة لقسم العروض.</p>}</div>
      </section>

      <section className="section products-section" id="products"><div className="section-head"><div><span className="eyebrow">اختار جهازك</span><h2>الموبايلات <em>المتاحة</em></h2></div><span className="count">{filtered.length} جهاز</span></div>
        <div className="filters"><label className="searchbox"><Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث عن اسم الجهاز أو الماركة..."/></label><label className="filter-select"><SlidersHorizontal size={17}/><select value={brand} onChange={e=>setBrand(e.target.value)}><option>الكل</option><option>Apple</option><option>Samsung</option><option>Xiaomi</option><option>OPPO</option><option>Realme</option><option>Huawei</option></select></label><label className="filter-select"><select value={condition} onChange={e=>setCondition(e.target.value)}><option>الكل</option><option>مستعمل</option><option>كسر زيرو</option></select></label><input className="price-input" type="number" placeholder="أقل سعر" value={minPrice} onChange={e=>setMinPrice(e.target.value)}/><input className="price-input" type="number" placeholder="أعلى سعر" value={maxPrice} onChange={e=>setMaxPrice(e.target.value)}/><button className={offersOnly?'filter-active':'filter-chip'} onClick={()=>setOffersOnly(!offersOnly)}><Tag size={15}/> العروض فقط</button></div>
        {loading&&<p className="empty">جاري تحميل المنتجات...</p>}
        <div className="product-grid">{filtered.map(p=><article className="product-card" key={p.id}><div className="product-image">{p.image?<img src={p.image} alt={p.name}/>:<div className="no-image"><Smartphone size={48}/></div>}{p.is_offer&&<span className="sale-badge">عرض</span>}{p.quantity<=0&&<span className="sold-badge">تم البيع</span>}</div><div className="product-info"><div className="product-meta"><span>{p.brand}</span><span>{p.condition}</span></div><h3>{p.name}</h3><p>{p.storage} • {p.grade}</p><div className="price-row"><b>{money(p.price)}</b>{p.old_price&&<del>{money(p.old_price)}</del>}</div><button className="buy-btn" disabled={p.quantity<=0} onClick={()=>orderOnWhatsApp(p)}><MessageCircle size={17}/>{p.quantity<=0?'غير متاح حاليًا':'استفسر واطلب على واتساب'}</button>{isAdmin&&<div className="admin-product-actions"><button onClick={()=>startEdit(p)}><Pencil size={15}/> تعديل</button><button onClick={()=>deleteProduct(p.id)}><Trash2 size={15}/> إخفاء</button></div>}</div></article>)}</div>
        {!loading&&filtered.length===0&&<div className="empty">مفيش أجهزة مطابقة للبحث حاليًا.</div>}
      </section>

      <section className="contact-band"><div><span className="eyebrow">محتاج تسأل عن جهاز؟</span><h2>إحنا معاك خطوة بخطوة</h2><p>اسأل عن حالة الجهاز والتوفر وطريقة الدفع والتوصيل مباشرة على واتساب.</p></div><a className="gold-btn" href={whatsappNumber?`https://wa.me/${whatsappNumber}`:'#'} target="_blank" rel="noreferrer"><MessageCircle size={18}/> تواصل مع أنس ستور</a></section>
    </main>
    <footer><a className="brandmark" href="#"><span className="brand-circle">AS</span><span><b>أنس ستور</b><small>ANAS STORE</small></span></a><p>© {new Date().getFullYear()} أنس ستور. جميع الحقوق محفوظة.</p><span>الكحلي • الذهبي • الثقة</span></footer>

    {showLogin&&<div className="modal-backdrop" onClick={()=>setShowLogin(false)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setShowLogin(false)}><X/></button><span className="eyebrow">منطقة الإدارة</span><h2>تسجيل دخول الإدارة</h2><form onSubmit={login}><input type="email" required placeholder="البريد الإلكتروني" value={email} onChange={e=>setEmail(e.target.value)}/><input type="password" required placeholder="كلمة المرور" value={password} onChange={e=>setPassword(e.target.value)}/><button className="gold-btn" type="submit">تسجيل الدخول</button></form>{authMessage&&<p className="form-message">{authMessage}</p>}</div></div>}

    {isAdmin&&<button className="admin-fab" onClick={()=>setShowAdmin(!showAdmin)}><LayoutDashboard size={18}/> لوحة الإدارة</button>}
    {showAdmin&&isAdmin&&<div className="admin-panel"><div className="admin-head"><h2>إدارة المنتجات</h2><button onClick={()=>setShowAdmin(false)}><X/></button></div><form onSubmit={saveProduct} className="admin-form"><h3>{editing?'تعديل منتج':'إضافة منتج جديد'}</h3><input required placeholder="اسم الجهاز" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/><div className="two-col"><select value={form.brand} onChange={e=>setForm({...form,brand:e.target.value})}><option>Apple</option><option>Samsung</option><option>Xiaomi</option><option>OPPO</option><option>Realme</option><option>Huawei</option></select><input placeholder="المساحة" value={form.storage} onChange={e=>setForm({...form,storage:e.target.value})}/></div><div className="two-col"><select value={form.condition} onChange={e=>setForm({...form,condition:e.target.value})}><option>مستعمل</option><option>كسر زيرو</option></select><select value={form.grade} onChange={e=>setForm({...form,grade:e.target.value})}><option>ممتاز</option><option>جيد جدًا</option><option>جيد</option></select></div><div className="two-col"><input required type="number" placeholder="السعر" value={form.price} onChange={e=>setForm({...form,price:e.target.value})}/><input type="number" placeholder="السعر قبل الخصم (اختياري)" value={form.old_price} onChange={e=>setForm({...form,old_price:e.target.value})}/></div><input placeholder="رابط صورة الجهاز" value={form.image} onChange={e=>setForm({...form,image:e.target.value})}/><input type="number" min="0" placeholder="الكمية" value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/><textarea placeholder="وصف ومواصفات الجهاز" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/><label className="check"><input type="checkbox" checked={form.is_offer} onChange={e=>setForm({...form,is_offer:e.target.checked})}/> أضف إلى أحدث العروض</label><button className="gold-btn" type="submit"><Plus size={17}/> حفظ المنتج</button>{editing&&<button type="button" className="cancel-btn" onClick={()=>{setEditing(null);setForm(emptyForm)}}>إلغاء التعديل</button>}</form><button className="logout-btn" onClick={logout}><LogOut size={16}/> تسجيل الخروج</button></div>}
    {notice&&<button className="toast" onClick={()=>setNotice('')}>{notice} <X size={15}/></button>}
  </div>
}