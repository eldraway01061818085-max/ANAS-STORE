import React, { useEffect, useMemo, useState } from 'react'
import { Search, SlidersHorizontal, ShoppingBag, Menu, X, Star, MessageCircle, ShieldCheck, Smartphone, Heart, LogIn, LayoutDashboard, Plus, Trash2, Pencil, LogOut, Tag, ChevronDown } from 'lucide-react'
import { supabase, whatsappNumber } from './supabase'

const money = n => `${Number(n || 0).toLocaleString('ar-EG')} جنيه`
const emptyForm = { name:'', brand:'Apple', storage:'128 جيجا', condition:'مستعمل', grade:'ممتاز', price:'', old_price:'', description:'', image:'', is_offer:false, quantity:1, active:true }

export default function App() {
  const [products,setProducts] = useState([])
  const [loading,setLoading] = useState(false)
  const [query,setQuery] = useState('')
  const [brand,setBrand] = useState('الكل')
  const [condition,setCondition] = useState('الكل')
  const [minPrice,setMinPrice] = useState('')
  const [maxPrice,setMaxPrice] = useState('')
  const [offersOnly,setOffersOnly] = useState(false)
  const [adminProducts,setAdminProducts] = useState([])
  const [adminOrders,setAdminOrders] = useState([])
  const [adminLoading,setAdminLoading] = useState(false)
  const [session,setSession] = useState(null)
  const [profile,setProfile] = useState(null)
  const [showLogin,setShowLogin] = useState(false)
  const [pendingProduct,setPendingProduct] = useState(null)
  const [accountName,setAccountName] = useState('')
  const [accountPhone,setAccountPhone] = useState('')
  const [orders,setOrders] = useState([])
  const [ordersLoading,setOrdersLoading] = useState(false)
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [authMessage,setAuthMessage] = useState('')
  const [form,setForm] = useState(emptyForm)
  const [editing,setEditing] = useState(null)
  const [notice,setNotice] = useState('')
  const [uploadingImage,setUploadingImage] = useState(false)
  const [mobileMenu,setMobileMenu] = useState(false)
  const [page,setPage] = useState(['#mobiles','#account','#admin','#admin-history'].includes(window.location.hash) ? window.location.hash.slice(1) : 'home')

  useEffect(() => {
    const syncPage = () => setPage(['#mobiles','#account','#admin','#admin-history'].includes(window.location.hash) ? window.location.hash.slice(1) : 'home')
    window.addEventListener('hashchange', syncPage)
    return () => window.removeEventListener('hashchange', syncPage)
  }, [])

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
    if (!session?.user || !pendingProduct) return
    const product = pendingProduct
    setPendingProduct(null)
    setShowLogin(false)
    orderOnWhatsApp(product)
  }, [session,pendingProduct])

  useEffect(() => {
    if (!supabase || !session?.user) { setProfile(null); return }
    supabase.from('profiles').select('*').eq('id',session.user.id).maybeSingle()
      .then(({data}) => setProfile(data))
  }, [session])

  const isAdmin = profile?.role === 'owner' || profile?.role === 'admin'
  const activeAdminOrders = adminOrders.filter(order => !['تم التسليم','ملغي'].includes(order.status))
  const historicalAdminOrders = adminOrders.filter(order => ['تم التسليم','ملغي'].includes(order.status))

  useEffect(() => {
    if (!['admin','admin-history'].includes(page) || !isAdmin || !supabase) return
    let alive = true
    setAdminLoading(true)
    Promise.all([supabase.from('products').select('*').order('created_at',{ascending:false}),supabase.from('orders').select('*').order('created_at',{ascending:false})]).then(([p,o]) => {
      if (!alive) return
      if (!p.error && p.data) setAdminProducts(p.data)
      if (!o.error && o.data) setAdminOrders(o.data)
      setAdminLoading(false)
    })
    return () => { alive = false }
  }, [page,isAdmin])

  useEffect(() => {
    if (!session?.user || !supabase) { setOrders([]); return }
    setAccountName(profile?.full_name || session.user.user_metadata?.full_name || session.user.user_metadata?.name || '')
    setAccountPhone(profile?.phone || '')
    if (page !== 'account') return
    let alive = true
    setOrdersLoading(true)
    supabase.from('orders').select('*').order('created_at',{ascending:false})
      .then(({data,error}) => {
        if (!alive) return
        if (!error && data) setOrders(data)
        setOrdersLoading(false)
      })
    return () => { alive = false }
  }, [session,page,profile])

  async function saveAccountDetails(e) {
    e.preventDefault()
    if (!supabase || !session?.user) return
    const {data,error} = await supabase.from('profiles')
      .update({full_name:accountName.trim(),phone:accountPhone.trim()})
      .eq('id',session.user.id).select().single()
    if (error) { setNotice('تعذر حفظ البيانات: '+error.message); return }
    setProfile(data)
    setNotice('تم حفظ بيانات حسابك.')
  }
  const filtered = useMemo(() => products.filter(p => {
    const q = query.trim().toLowerCase()
    const matches = !q || [p.name,p.brand,p.storage,p.condition].some(v => String(v||'').toLowerCase().includes(q))
    return matches && (brand === 'الكل' || p.brand === brand) &&
      (condition === 'الكل' || p.condition === condition) &&
      (!minPrice || Number(p.price) >= Number(minPrice)) &&
      (!maxPrice || Number(p.price) <= Number(maxPrice)) &&
      (!offersOnly || p.is_offer)
  }),[products,query,brand,condition,minPrice,maxPrice,offersOnly])

  async function orderOnWhatsApp(product) {
    const phone = whatsappNumber
    if (!phone) { setNotice('رقم واتساب المتجر غير مضبوط. أضفه في إعدادات النشر.'); return }
    if (!session?.user) { setPendingProduct(product); setAuthMessage('سجّل الدخول أو أنشئ حسابًا لإكمال طلب الجهاز.'); setShowLogin(true); return }
    const customerName = profile?.full_name || session.user.user_metadata?.full_name || session.user.user_metadata?.name || session.user.email || 'عميل أنس ستور'
    const payload = {user_id:session.user.id,customer_name:customerName,customer_phone:profile?.phone || '',items:[{product_id:product.id,name:product.name,brand:product.brand,storage:product.storage,condition:product.condition,price:Number(product.price),quantity:1}],total:Number(product.price)}
    const {error} = await supabase.from('orders').insert(payload)
    if (error) { setNotice('لم نتمكن من حفظ الطلب: '+error.message); return }
    const text = `مرحبًا أنس ستور، أريد طلب الجهاز التالي:\n${product.name}\nالسعر: ${money(product.price)}\nالحالة: ${product.condition} - ${product.grade}\nالاسم: ${customerName}\nمن فضلكم أكدوا التوفر وطريقة الدفع.`
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`,'_blank','noopener,noreferrer')
  }

  async function login(e) {
    e.preventDefault(); setAuthMessage('')
    if (!supabase) { setAuthMessage('اربط Supabase أولًا بإضافة بيانات المشروع في إعدادات Vercel.'); return }
    const {error} = await supabase.auth.signInWithPassword({email,password})
    setAuthMessage(error ? error.message : 'تم تسجيل الدخول.')
  }

  async function loginWithGoogle() {
    setAuthMessage('')
    if (!supabase) {
      setAuthMessage('اربط Supabase أولًا من إعدادات Vercel.')
      return
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: 'https://anas-store-rho.vercel.app' }
    })
    if (error) setAuthMessage('تعذر بدء تسجيل الدخول بجوجل: ' + error.message)
  }

  async function logout() { await supabase?.auth.signOut(); setShowAdmin(false) }

  async function uploadProductImage(file) {
    if (!file) return
    if (!file.type.startsWith('image/')) { setNotice('اختار ملف صورة فقط.'); return }
    if (file.size > 5 * 1024 * 1024) { setNotice('حجم الصورة أكبر من 5 ميجابايت. اختار صورة أصغر.'); return }
    const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME
    const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET
    if (!cloudName || !uploadPreset) { setNotice('إعدادات رفع الصور غير مكتملة.'); return }
    setUploadingImage(true)
    setNotice('جاري رفع الصورة...')
    try {
      const body = new FormData()
      body.append('file', file)
      body.append('upload_preset', uploadPreset)
      body.append('folder', 'anas-store/products')
      const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method:'POST', body })
      const result = await response.json()
      if (!response.ok) throw new Error(result?.error?.message || 'تعذر رفع الصورة.')
      setForm(current => ({...current,image:result.secure_url}))
      setNotice('تم رفع الصورة بنجاح.')
    } catch (error) {
      setNotice('فشل رفع الصورة: ' + (error.message || 'حاول مرة أخرى.'))
    } finally {
      setUploadingImage(false)
    }
  }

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
    const {data:allProducts} = await supabase.from('products').select('*').order('created_at',{ascending:false})
    if (allProducts) setAdminProducts(allProducts)
    setForm(emptyForm); setEditing(null); setNotice('تم حفظ المنتج.')
  }

  async function deleteProduct(id) {
    if (!supabase || !isAdmin || !confirm('حذف المنتج نهائيًا؟ لا يمكن التراجع عن الحذف.')) return
    const {error} = await supabase.from('products').delete().eq('id',id)
    if (error) { setNotice('تعذر حذف المنتج: '+error.message); return }
    setProducts(p => p.filter(x => x.id !== id)); setAdminProducts(p => p.filter(x => x.id !== id))
    setNotice('تم حذف المنتج نهائيًا.')
  }

  async function updateOrderStatus(id,status) {
    const {error} = await supabase.from('orders').update({status}).eq('id',id)
    if (error) { setNotice('تعذر تحديث الطلب: '+error.message); return }
    setAdminOrders(list=>list.map(order=>order.id===id?{...order,status}:order))
    setOrders(list=>list.map(order=>order.id===id?{...order,status}:order))
    setNotice('تم تحديث حالة الطلب.')
  }

  async function deleteHistoricalOrder(id) {
    if (!supabase || !isAdmin || !confirm('هل أنت متأكد من حذف هذا الطلب نهائيًا من السجلات السابقة؟ لا يمكن التراجع عن الحذف.')) return
    const {data,error} = await supabase.rpc('admin_delete_order',{p_order_id:id})
    if (error || data !== true) { setNotice('تعذر حذف الطلب: '+(error?.message || 'لم يتم العثور على الطلب أو لا تملك صلاحية الحذف')); return }
    setAdminOrders(list=>list.filter(order=>order.id!==id))
    setOrders(list=>list.filter(order=>order.id!==id))
    setNotice('تم حذف الطلب من السجلات السابقة.')
  }

  function startEdit(p) { setEditing(p.id); setForm({...p,old_price:p.old_price ?? ''}); window.scrollTo({top:0,behavior:'smooth'}) }

  return <div className="app">
    <div className="topline">أنس ستور • موبايلات مستعملة وكسر زيرو • تواصل معنا على واتساب</div>
    <header className="header">
      <button className="icon-btn mobile-toggle" onClick={()=>setMobileMenu(!mobileMenu)} aria-label="القائمة">{mobileMenu?<X/>:<Menu/>}</button>
      <a className="brandmark" href="#"><img className="brand-logo" src="/IMG-20261208-WA0009.jpg" alt="شعار أنس ستور"/><span><b>أنس ستور</b><small>ANAS STORE</small></span></a>
      <nav className={mobileMenu?'nav open':'nav'}>
        <a href="#home" onClick={()=>setMobileMenu(false)}>الرئيسية</a><a href="#mobiles" onClick={()=>{setOffersOnly(false);setMobileMenu(false)}}>الموبايلات</a><a href="#mobiles" onClick={()=>{setOffersOnly(true);setMobileMenu(false)}}>أحدث العروض</a><a href="#account" onClick={()=>setMobileMenu(false)}>حسابي</a>
      </nav>
      <div className="header-actions"><a className="outline-btn" href="#account">حسابي</a>{isAdmin?<><a className="outline-btn" href="#admin"><LayoutDashboard size={17}/> لوحة الإدارة</a><a className="outline-btn" href="#admin-history">سجلات الطلبات السابقة</a></>:<button className="outline-btn" onClick={()=>setShowLogin(true)}><LogIn size={17}/> دخول الإدارة</button>}<a className="bag-btn" href="#mobiles"><ShoppingBag size={18}/><span>تصفح الأجهزة</span></a></div>
    </header>

    <main>
      {page === 'home' && <>
      <section className="hero" id="home">
        <div className="hero-copy"><span className="eyebrow"><span className="gold-dot"/> اختيارك المضمون يبدأ من هنا</span><h1>موبايلك الجديد<br/><em>بسعر يستاهل</em></h1><p>اكتشف مجموعة مختارة من الموبايلات المستعملة وكسر الزيرو، وشوف أحدث العروض المتاحة من أنس ستور.</p><div className="hero-actions"><a className="gold-btn" href="#mobiles">اكتشف الأجهزة <span>←</span></a><a className="text-link" href="#offers">شاهد أحدث العروض</a></div><div className="trust-row"><span><ShieldCheck size={17}/> تفاصيل واضحة</span><span><MessageCircle size={17}/> تأكيد الطلب على واتساب</span></div></div>

      </section>

      <section className="benefits"><div><ShieldCheck/><span><b>اختيارات واضحة</b><small>شوف حالة كل جهاز</small></span></div><div><Smartphone/><span><b>أجهزة متنوعة</b><small>ماركات ومساحات مختلفة</small></span></div><div><MessageCircle/><span><b>تواصل مباشر</b><small>اتفق على التفاصيل عبر واتساب</small></span></div></section>

      <section className="section" id="offers"><div className="section-head"><div><span className="eyebrow">مختارة من أجلك</span><h2>أحدث <em>العروض</em></h2></div><a className="view-all" href="#mobiles" onClick={()=>setOffersOnly(false)}>كل الأجهزة ←</a></div>
        <div className="offer-strip">{products.filter(p=>p.is_offer).slice(0,3).map(p=><article className="offer-mini" key={p.id}><div className="offer-mini-image">{p.image?<img src={p.image} alt={p.name}/>:<div className="no-image"><Smartphone size={34}/></div>}</div><div className="offer-mini-info"><span className="offer-tag">عرض خاص</span><b>{p.name}</b><span className="offer-mini-price">{money(p.price)}</span></div></article>)}{!products.some(p=>p.is_offer)&&<p>العروض الجديدة هتظهر هنا لما المالك يضيف أجهزة لقسم العروض.</p>}</div>
      </section>

      <section className="section products-section home-products">
        <div className="section-head"><div><span className="eyebrow">متاحة للزوار بدون تسجيل</span><h2>الأجهزة <em>المتوفرة</em></h2></div><a className="view-all" href="#mobiles">عرض كل الأجهزة ←</a></div>
        {loading&&<p className="empty">جاري تحميل الأجهزة...</p>}
        <div className="product-grid">{products.slice(0,8).map(p=><article className="product-card" key={p.id}>
          <div className="product-image">{p.image?<img src={p.image} alt={p.name}/>:<div className="no-image"><Smartphone size={48}/></div>}{p.is_offer&&<span className="sale-badge">عرض</span>}{p.quantity<=0&&<span className="sold-badge">تم البيع</span>}</div>
          <div className="product-info"><div className="product-meta"><span>{p.brand}</span><span>{p.condition}</span></div><h3>{p.name}</h3><p>{p.storage} • {p.grade}</p><div className="price-row"><b>{money(p.price)}</b>{p.old_price&&<del>{money(p.old_price)}</del>}</div>
            <button className="buy-btn" disabled={p.quantity<=0} onClick={()=>orderOnWhatsApp(p)}><MessageCircle size={17}/>{p.quantity<=0?'غير متاح حاليًا':session?.user?'اطلب على واتساب':'سجّل الدخول واطلب'}</button>
          </div></article>)}</div>
        {!loading&&products.length===0&&<div className="empty">لا توجد أجهزة معروضة حاليًا.</div>}
      </section>

      </>}

      {page === 'account' && <section className="section account-page">
        <div className="section-head"><div><span className="eyebrow">مساحتك الخاصة</span><h2>حسابي</h2></div><a className="text-link" href="#home">العودة للرئيسية ←</a></div>
        {!session?.user ? <div className="account-page-card"><h3>أهلًا بك في أنس ستور</h3><p>سجّل الدخول لمشاهدة بياناتك وطلباتك.</p><button className="gold-btn" onClick={()=>setShowLogin(true)}>تسجيل الدخول</button></div> : <>
          <div className="account-page-card">
            <h3>بيانات الحساب</h3><p className="account-email">{session.user.email}</p>
            <form className="account-details-form" onSubmit={saveAccountDetails}>
              <label>الاسم<input value={accountName} onChange={e=>setAccountName(e.target.value)} placeholder="اكتب اسمك" required/></label>
              <label>رقم الهاتف<input value={accountPhone} onChange={e=>setAccountPhone(e.target.value)} placeholder="رقم الهاتف (اختياري)" inputMode="tel"/></label>
              <button className="gold-btn" type="submit">حفظ البيانات</button>
            </form>
            <p className="account-status">نوع الحساب: {isAdmin?'مالك المتجر':'عميل'}</p>
            {isAdmin&&<a className="outline-btn" href="#admin">فتح لوحة الإدارة</a>}
          </div>
          <div className="account-orders"><div className="section-head"><h2>طلباتي</h2><span className="count">{orders.length} طلب</span></div>
            {ordersLoading?<p className="empty">جاري تحميل طلباتك...</p>:orders.length===0?<div className="account-page-card"><p>لسه معندكش طلبات. لما تطلب جهاز هتلاقيه هنا.</p><a className="gold-btn" href="#mobiles">تصفح الموبايلات</a></div>:orders.map(order=><article className="order-card" key={order.id}>
              <div className="order-card-head"><b>طلب رقم {order.id.slice(0,8).toUpperCase()}</b><span className="order-status">{order.status}</span></div>
              <p>{new Date(order.created_at).toLocaleString('ar-EG')}</p>
              {(order.items||[]).map((item,index)=><div className="order-item" key={index}><span>{item.name} · {item.storage}</span><b>{money(item.price)}</b></div>)}
              <div className="order-total">الإجمالي: {money(order.total)}</div>
            </article>)}
          </div>
          <button className="logout-btn" onClick={logout}><LogOut size={16}/> تسجيل الخروج</button>
        </>}
      </section>}

      {page === 'admin' && null}
      {page === 'admin' && <section className="section admin-page">
        {!isAdmin ? <div className="account-page-card"><h2>الدخول للإدارة غير متاح</h2><p>سجّل الدخول بحساب مالك المتجر.</p><button className="gold-btn" onClick={()=>setShowLogin(true)}>تسجيل الدخول</button></div> : <>
          <div className="section-head"><div><span className="eyebrow">إدارة المتجر</span><h2>لوحة الإدارة</h2></div><a className="text-link" href="#home">العودة للمتجر ←</a></div>
          <div className="admin-tabs"><span>{activeAdminOrders.length} طلب حالي</span><a className="outline-btn" href="#admin-history">سجلات الطلبات السابقة ({historicalAdminOrders.length})</a><span>{adminProducts.length} منتج</span></div>
          <div className="admin-orders-section"><h2>طلبات الموبايلات</h2>
            {adminLoading?<p className="empty">جاري تحميل البيانات...</p>:activeAdminOrders.length===0?<div className="account-page-card">لا توجد طلبات حالية. الطلبات التي تم تسليمها أو إلغاؤها موجودة في سجلات الطلبات السابقة.</div>:activeAdminOrders.map(order=><article className="admin-order-card" key={order.id}>
              <div className="admin-order-top"><div><b>طلب #{order.id.slice(0,8).toUpperCase()}</b><small>{new Date(order.created_at).toLocaleString('ar-EG')}</small></div><select value={order.status} onChange={e=>updateOrderStatus(order.id,e.target.value)}><option>قيد المراجعة</option><option>تم التأكيد</option><option>تم الشحن</option><option>تم التسليم</option><option>ملغي</option></select></div>
              <p><b>العميل:</b> {order.customer_name} · {order.customer_phone||'بدون رقم هاتف'}</p>
              {(order.items||[]).map((item,i)=><div className="order-item" key={i}><span>{item.name} · {item.storage} · {item.condition}</span><b>{money(item.price)}</b></div>)}
              <div className="order-total">الإجمالي: {money(order.total)}</div>
              <a className="text-link" href={whatsappNumber ? 'https://wa.me/'+whatsappNumber+'?text='+encodeURIComponent('بخصوص طلب '+order.id.slice(0,8)+' من '+order.customer_name) : '#'} target="_blank" rel="noreferrer">فتح واتساب للتواصل مع العميل</a>
            </article>)}
          </div>
          <div className="admin-products-section"><h2>إضافة منتج وإدارة المنتجات</h2>
            <form onSubmit={saveProduct} className="admin-form admin-form-page"><h3>{editing?'تعديل منتج':'إضافة منتج جديد'}</h3><input required placeholder="اسم الجهاز" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/><div className="two-col"><select value={form.brand} onChange={e=>setForm({...form,brand:e.target.value})}><option>Apple</option><option>Samsung</option><option>Xiaomi</option><option>OPPO</option><option>Realme</option><option>Huawei</option></select><input placeholder="المساحة" value={form.storage} onChange={e=>setForm({...form,storage:e.target.value})}/></div><div className="two-col"><select value={form.condition} onChange={e=>setForm({...form,condition:e.target.value})}><option>مستعمل</option><option>كسر زيرو</option></select><select value={form.grade} onChange={e=>setForm({...form,grade:e.target.value})}><option>ممتاز</option><option>جيد جدًا</option><option>جيد</option></select></div><div className="two-col"><input required type="number" placeholder="السعر" value={form.price} onChange={e=>setForm({...form,price:e.target.value})}/><input type="number" placeholder="السعر قبل الخصم (اختياري)" value={form.old_price} onChange={e=>setForm({...form,old_price:e.target.value})}/></div><label className="image-upload-field"><span>صورة المنتج من الهاتف</span><input type="file" accept="image/*" disabled={uploadingImage} onChange={e=>{const file=e.target.files?.[0]; if(file) uploadProductImage(file); e.target.value=''}}/>{uploadingImage&&<small>جاري رفع الصورة...</small>}{form.image&&<div className="image-preview"><img src={form.image} alt="معاينة صورة المنتج"/><button type="button" className="cancel-btn" onClick={()=>setForm({...form,image:''})}>إزالة الصورة</button></div>}</label><input type="number" min="0" placeholder="الكمية" value={form.quantity} onChange={e=>setForm({...form,quantity:e.target.value})}/><textarea placeholder="وصف ومواصفات الجهاز" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/><label className="check"><input type="checkbox" checked={form.is_offer} onChange={e=>setForm({...form,is_offer:e.target.checked})}/> أضف إلى أحدث العروض</label><button className="gold-btn" type="submit"><Plus size={17}/> حفظ المنتج</button>{editing&&<button type="button" className="cancel-btn" onClick={()=>{setEditing(null);setForm(emptyForm)}}>إلغاء التعديل</button>}</form>
            <h3 className="admin-inventory-title">كل المنتجات بما فيها المنتجات غير المعروضة</h3>
            {adminProducts.map(p=><article className="admin-inventory-item" key={p.id}><div><b>{p.name}</b><small>{p.brand} · {p.storage} · {money(p.price)} · {p.active?'ظاهر في المتجر':'غير معروض'}</small></div><div><button onClick={()=>startEdit(p)}><Pencil size={15}/> تعديل</button><button className="danger-btn" onClick={()=>deleteProduct(p.id)}><Trash2 size={15}/> حذف نهائي</button></div></article>)}
          </div>
          <button className="logout-btn" onClick={logout}><LogOut size={16}/> تسجيل الخروج</button>
        </>}
      </section>}


      {page === 'admin-history' && <section className="section admin-page">
        {!isAdmin ? <div className="account-page-card"><h2>الدخول للإدارة غير متاح</h2><p>سجّل الدخول بحساب مالك المتجر.</p><button className="gold-btn" onClick={()=>setShowLogin(true)}>تسجيل الدخول</button></div> : <div>
          <div className="section-head"><div><span className="eyebrow">أرشيف المتجر</span><h2>سجلات الطلبات السابقة</h2></div><a className="text-link" href="#admin">العودة للوحة الإدارة ←</a></div>
          <div className="admin-tabs"><span>{historicalAdminOrders.length} طلب سابق</span><span>تم التسليم أو الإلغاء</span></div>
          <div className="admin-orders-section"><h2>الطلبات السابقة</h2>
            {adminLoading?<p className="empty">جاري تحميل السجلات...</p>:historicalAdminOrders.length===0?<div className="account-page-card">لا توجد طلبات سابقة حتى الآن. الطلبات التي حالتها «تم التسليم» أو «ملغي» ستظهر هنا تلقائيًا.</div>:historicalAdminOrders.map(order=><article className="admin-order-card" key={order.id}>
              <div className="admin-order-top"><div><b>طلب #{order.id.slice(0,8).toUpperCase()}</b><small>{new Date(order.created_at).toLocaleString('ar-EG')}</small></div><select value={order.status} onChange={e=>updateOrderStatus(order.id,e.target.value)}><option>قيد المراجعة</option><option>تم التأكيد</option><option>تم الشحن</option><option>تم التسليم</option><option>ملغي</option></select></div>
              <p><b>العميل:</b> {order.customer_name} · {order.customer_phone||'بدون رقم هاتف'}</p>
              {(order.items||[]).map((item,i)=><div className="order-item" key={i}><span>{item.name} · {item.storage} · {item.condition}</span><b>{money(item.price)}</b></div>)}
              <div className="order-total">الإجمالي: {money(order.total)}</div>
              <div className="history-order-actions"><span className="order-status">{order.status}</span><button type="button" className="history-delete-btn" onClick={()=>deleteHistoricalOrder(order.id)}><Trash2 size={15}/> حذف هذا الطلب</button></div>
            </article>)}
          </div>
          <button className="logout-btn" onClick={logout}><LogOut size={16}/> تسجيل الخروج</button>
        </div>}
      </section>}
      {page === 'mobiles' && <section className="section products-section mobiles-page" id="products"><div className="section-head"><div><span className="eyebrow">صفحة الأجهزة</span><h2>كل <em>الموبايلات</em></h2></div><span className="count">{filtered.length} جهاز</span></div><a className="text-link mobiles-back" href="#home">← العودة للرئيسية</a>
        <div className="filters"><label className="searchbox"><Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث عن اسم الجهاز أو الماركة..."/></label><label className="filter-select"><SlidersHorizontal size={17}/><select value={brand} onChange={e=>setBrand(e.target.value)}><option>الكل</option><option>Apple</option><option>Samsung</option><option>Xiaomi</option><option>OPPO</option><option>Realme</option><option>Huawei</option></select></label><label className="filter-select"><select value={condition} onChange={e=>setCondition(e.target.value)}><option>الكل</option><option>مستعمل</option><option>كسر زيرو</option></select></label><input className="price-input" type="number" placeholder="أقل سعر" value={minPrice} onChange={e=>setMinPrice(e.target.value)}/><input className="price-input" type="number" placeholder="أعلى سعر" value={maxPrice} onChange={e=>setMaxPrice(e.target.value)}/><button className={offersOnly?'filter-active':'filter-chip'} onClick={()=>setOffersOnly(!offersOnly)}><Tag size={15}/> العروض فقط</button></div>
        {loading&&<p className="empty">جاري تحميل المنتجات...</p>}
        <div className="product-grid">{filtered.map(p=><article className="product-card" key={p.id}><div className="product-image">{p.image?<img src={p.image} alt={p.name}/>:<div className="no-image"><Smartphone size={48}/></div>}{p.is_offer&&<span className="sale-badge">عرض</span>}{p.quantity<=0&&<span className="sold-badge">تم البيع</span>}</div><div className="product-info"><div className="product-meta"><span>{p.brand}</span><span>{p.condition}</span></div><h3>{p.name}</h3><p>{p.storage} • {p.grade}</p><div className="price-row"><b>{money(p.price)}</b>{p.old_price&&<del>{money(p.old_price)}</del>}</div><button className="buy-btn" disabled={p.quantity<=0} onClick={()=>orderOnWhatsApp(p)}><MessageCircle size={17}/>{p.quantity<=0?'غير متاح حاليًا':'استفسر واطلب على واتساب'}</button></div></article>)}</div>
        {!loading&&filtered.length===0&&<div className="empty">مفيش أجهزة مطابقة للبحث حاليًا.</div>}
      </section>}

      {page === 'home' && <section className="contact-band"><div><span className="eyebrow">محتاج تسأل عن جهاز؟</span><h2>إحنا معاك خطوة بخطوة</h2><p>اسأل عن حالة الجهاز والتوفر وطريقة الدفع والتوصيل مباشرة على واتساب.</p></div><a className="gold-btn" href={whatsappNumber?`https://wa.me/${whatsappNumber}`:'#'} target="_blank" rel="noreferrer"><MessageCircle size={18}/> تواصل مع أنس ستور</a></section>}
    </main>
    <footer><a className="brandmark" href="#"><img className="brand-logo" src="/IMG-20261208-WA0009.jpg" alt="شعار أنس ستور"/><span><b>أنس ستور</b><small>ANAS STORE</small></span></a><p>© {new Date().getFullYear()} أنس ستور. جميع الحقوق محفوظة.</p><span>الكحلي • الذهبي • الثقة</span></footer>

    {showLogin&&<div className="modal-backdrop" onClick={()=>setShowLogin(false)}><div className="modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setShowLogin(false)}><X/></button><span className="eyebrow">حساب أنس ستور</span><h2>{pendingProduct ? "سجّل الدخول لإتمام الطلب" : "تسجيل الدخول"}</h2><p className="form-message">تقدر تتصفح الأجهزة والصور والأسعار من غير حساب. تسجيل الدخول مطلوب قبل إرسال الطلب.</p><form onSubmit={login}><input type="email" required placeholder="البريد الإلكتروني" value={email} onChange={e=>setEmail(e.target.value)}/><input type="password" required placeholder="كلمة المرور" value={password} onChange={e=>setPassword(e.target.value)}/><button className="gold-btn" type="submit">تسجيل الدخول</button></form><button type="button" className="google-login-btn" onClick={loginWithGoogle}><span className="google-g">G</span> تسجيل الدخول باستخدام Google</button>{authMessage&&<p className="form-message">{authMessage}</p>}</div></div>}

    {notice&&<button className="toast" onClick={()=>setNotice('')}>{notice} <X size={15}/></button>}
  </div>
}