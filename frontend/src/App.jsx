import React, { useEffect, useMemo, useRef, useState } from 'react'
import VILLES from './villes.json'
import Fresque, { PIECES, Cachet } from './Fresque.jsx'
import Carte from './Carte.jsx'
import { LangueContexte, outils, useLangue, langueInitiale } from './i18n.js'

/* global __COGNITO_CLIENT_ID__ */
const ETAPES = [
  { id: 'recue', icone: 'enveloppe' },
  { id: 'lue', icone: 'lunettes' },
  { id: 'fabrication', icone: 'marteau' },
  { id: 'emballee', icone: 'cadeau' },
  { id: 'traineau', icone: 'traineau' },
]

const pause = (ms) => new Promise((r) => setTimeout(r, ms))
const lire = (k) => { try { return sessionStorage.getItem(k) } catch { return null } }
const ecrire = (k, v) => { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k) } catch { /* stockage indisponible */ } }
const dateCachet = (iso) => {
  const d = iso ? new Date(iso) : new Date()
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getFullYear()).slice(2)}`
}
const jeuDemo = (lg) => (lg === 'en' ? '/lettres-en.json' : '/lettres.json')

async function api(chemin, { jeton, ...opts } = {}) {
  const r = await fetch('/api' + chemin, {
    ...opts,
    headers: { 'content-type': 'application/json', ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) },
  })
  const corps = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.blob()
  if (!r.ok) throw Object.assign(new Error(corps?.erreur || corps?.message || r.statusText), { code: r.status })
  return corps
}

// Suivi en direct : connexion WebSocket à l'API Gateway (relayée par Vite sous /direct).
// Renvoie true tant que la connexion est ouverte ; se reconnecte après une coupure.
function useDirect(requete, surMessage) {
  const [ouvert, setOuvert] = useState(false)
  const rappel = useRef(surMessage)
  rappel.current = surMessage
  useEffect(() => {
    if (!requete) return
    let ws, fini = false, attente
    const ouvrir = () => {
      try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/direct?${requete}`) }
      catch { return }
      ws.onopen = () => setOuvert(true)
      ws.onmessage = (e) => { try { rappel.current(JSON.parse(e.data)) } catch { /* message illisible */ } }
      ws.onclose = () => { setOuvert(false); if (!fini) attente = setTimeout(ouvrir, 3000) }
    }
    ouvrir()
    return () => { fini = true; clearTimeout(attente); ws?.close() }
  }, [requete])
  return ouvert
}

function useEtroit(largeur = 760) {
  const req = `(max-width: ${largeur}px)`
  const [etroit, setEtroit] = useState(() => window.matchMedia(req).matches)
  useEffect(() => {
    const m = window.matchMedia(req)
    const f = () => setEtroit(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return etroit
}

function useHash() {
  const [h, setH] = useState(window.location.hash || '#/')
  useEffect(() => {
    const f = () => setH(window.location.hash || '#/')
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return h
}

/* ------------------------------------------------------------------ pictogrammes */
const TRACES = {
  enveloppe: <><rect x="3" y="6" width="26" height="20" rx="1.5" /><path d="M3 7l13 10 13-10" /></>,
  lunettes: <><circle cx="9" cy="19" r="5.5" /><circle cx="23" cy="19" r="5.5" /><path d="M14.5 19c1-1.6 2-1.6 3 0M3.5 18L6 10M28.5 18L26 10" /></>,
  marteau: <><path d="M7 9h12v6H7z" /><path d="M19 10.5l5-1.5v6l-5-1.5" /><path d="M12 15v13" /></>,
  cadeau: <><rect x="4" y="13" width="24" height="15" /><rect x="3" y="9" width="26" height="4" /><path d="M16 9v19M16 9c-3-5-8-5-8-1.5S13 9 16 9c3 0 8 1 8-1.5S19 4 16 9" /></>,
  traineau: <><path d="M5 20h17c3 0 5-2 5-5V9" /><path d="M2 25h22c3 0 5-1.5 5-4" /><path d="M9 20v5M19 20v5M8 20V12h11v8" /></>,
  etoile: <path d="M16 3l3.4 8.6L28 13l-6.6 5.8L23.6 28 16 23.2 8.4 28l2.2-9.2L4 13l8.6-1.4z" />,
  caisse: <><rect x="4" y="9" width="24" height="17" /><path d="M4 15h24M4 20h24M10 9v17M22 9v17" /></>,
}
function Picto({ nom, taille = 28 }) {
  return (
    <svg className="picto" width={taille} height={taille} viewBox="0 0 32 32" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{TRACES[nom]}</svg>
  )
}

// Drapeaux dessinés (les émojis drapeaux ne s'affichent pas sous Windows).
function Drapeau({ code }) {
  if (code === 'fr') return (
    <svg width="28" height="20" viewBox="0 0 3 2" aria-hidden="true">
      <rect width="1" height="2" fill="#002395" /><rect x="1" width="1" height="2" fill="#fff" /><rect x="2" width="1" height="2" fill="#ed2939" />
    </svg>
  )
  return (
    <svg width="28" height="20" viewBox="0 0 60 40" aria-hidden="true">
      <clipPath id="uk"><rect width="60" height="40" /></clipPath>
      <g clipPath="url(#uk)">
        <rect width="60" height="40" fill="#012169" />
        <path d="M0 0L60 40M60 0L0 40" stroke="#fff" strokeWidth="8" />
        <path d="M0 0L60 40M60 0L0 40" stroke="#c8102e" strokeWidth="3" />
        <path d="M30 0v40M0 20h60" stroke="#fff" strokeWidth="12" />
        <path d="M30 0v40M0 20h60" stroke="#c8102e" strokeWidth="7" />
      </g>
    </svg>
  )
}

/* ------------------------------------------------------------------ cadre */
export default function App() {
  const h = useHash()
  const [lg, setLg] = useState(langueInitiale)
  const o = useMemo(() => outils(lg), [lg])
  useEffect(() => {
    document.documentElement.lang = lg
    document.title = o.t('marque')
    try { localStorage.setItem('langue', lg) } catch { /* stockage indisponible */ }
  }, [lg])
  const { t } = o
  return (
    <LangueContexte.Provider value={o}>
      <header className="entete">
        <a href="#/" className="marque"><Picto nom="etoile" taille={26} /> {t('marque')}</a>
        <nav>
          <a href="#/" aria-current={h === '#/' ? 'page' : undefined}>{t('navEcrire')}</a>
          <a href="#/atelier" aria-current={h === '#/atelier' ? 'page' : undefined}>{t('navAtelier')}</a>
          <div className="langues" role="group" aria-label="Langue / Language">
            {[['fr', 'Français'], ['en', 'English']].map(([code, nom]) => (
              <button key={code} className={lg === code ? 'active' : ''} aria-pressed={lg === code} title={nom} onClick={() => setLg(code)}>
                <Drapeau code={code} /><span className="sr">{nom}</span>
              </button>
            ))}
          </div>
        </nav>
      </header>
      <main>{h === '#/atelier' ? <Atelier /> : <Ecrire key={lg} />}</main>
      <footer className="pied">{t('pied')}</footer>
    </LangueContexte.Provider>
  )
}

/* ------------------------------------------------------------------ écrire */
function Ecrire() {
  const { t, lg, jouet, nombre, ville } = useLangue()
  const [f, setF] = useState({ prenom: '', age: 7, ville: 'Rennes', texte: '' })
  const [dessin, setDessin] = useState(null)
  const [envoi, setEnvoi] = useState(null)
  const [erreur, setErreur] = useState('')
  const [suivi, setSuivi] = useState(null)
  const maj = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const enDirect = useDirect(envoi?.id ? `lettre=${envoi.id}` : null, (msg) => {
    for (const ch of msg.changements || []) if (ch.id === envoi?.id) setSuivi((s) => ({ ...s, ...ch }))
  })
  useEffect(() => {        // lecture initiale, puis toutes les 5 s en secours si le direct tombe
    if (!envoi?.id) return
    let actif = true
    ;(async () => {
      while (actif) {
        try { setSuivi(await api('/suivi/' + envoi.id)) } catch { /* pas encore visible */ }
        await pause(5000)
      }
    })()
    return () => { actif = false }
  }, [envoi?.id])

  const auHasard = async () => {
    const lettres = (await (await fetch(jeuDemo(lg))).json()).filter((x) => !['illisible', 'doublon'].includes(x.cas))
    const l = lettres[Math.floor(Math.random() * lettres.length)]
    setF({ prenom: l.prenom, age: l.age, ville: l.ville, texte: l.texte })
  }
  const choisirDessin = (e) => {
    const fichier = e.target.files?.[0]
    if (!fichier) return setDessin(null)
    if (fichier.size > 1_500_000) return setErreur(t('dessinLourd'))
    const lecteur = new FileReader()
    lecteur.onload = () => setDessin(lecteur.result)
    lecteur.readAsDataURL(fichier)
  }
  const poster = async (e) => {
    e.preventDefault()
    setErreur(''); setSuivi(null)
    try {
      setEnvoi({ ...(await api('/lettres', { method: 'POST', body: JSON.stringify({ ...f, age: Number(f.age), dessin }) })), ville: f.ville, t: new Date().toISOString() })
    } catch (err) { setErreur(err.code === 400 ? t('erreur400') : err.message) }
  }
  const nouvelle = () => { setEnvoi(null); setSuivi(null); setDessin(null); setF({ ...f, texte: '' }) }

  return (
    <section className="ecrire">
      <form className="lettre" onSubmit={poster}>
        <div className="timbre" aria-hidden="true"><span><Picto nom="etoile" taille={30} />{t('timbre')}</span></div>
        {envoi && <div className="cachet-envoi"><Cachet ville={ville(envoi.ville)} date={dateCachet(envoi.t)} taille={110} id="envoi" /></div>}
        <h1>{t('salut')}</h1>
        <div className="identite">
          <label>{t('jeMappelle')}<input value={f.prenom} onChange={maj('prenom')} required maxLength={40} disabled={!!envoi} /></label>
          <label className="age">{t('jai')}<input type="number" min="1" max="99" value={f.age} onChange={maj('age')} disabled={!!envoi} /><span>{t('ans')}</span></label>
          <label>{t('jHabite')}
            <select value={f.ville} onChange={maj('ville')} disabled={!!envoi}>{[...VILLES].sort((a, b) => ville(a).localeCompare(ville(b), lg)).map((v) => <option key={v} value={v}>{ville(v)}</option>)}</select>
          </label>
        </div>
        <textarea className="manuscrit" rows={9} value={f.texte} onChange={maj('texte')} required maxLength={3000} disabled={!!envoi}
          aria-label={t('taLettre')} placeholder={t('placeholder')} />
        {dessin && <img className="dessin-joint" src={dessin} alt={t('tonDessin')} />}
        <div className="actions">
          {!envoi ? (
            <>
              <label className="lien">{t('joindre')}<input type="file" accept="image/png,image/jpeg" onChange={choisirDessin} /></label>
              <button type="button" className="lien" onClick={auHasard}>{t('auHasard')}</button>
              <span className="espace" />
              <button className="bouton">{t('poster')}</button>
            </>
          ) : (
            <><span className="espace" /><button type="button" className="lien" onClick={nouvelle}>{t('autre')}</button></>
          )}
        </div>
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
      </form>

      <aside className="trajet" aria-live="polite">
        <h2>{t('trajet')}</h2>
        {!envoi && <p className="discret">{t('trajetVide')}</p>}
        {envoi && (
          <>
            <p className="discret">{t('numero', { id: envoi.id })}{envoi.deja_recue && t('dejaRecue')}</p>
            <p className={'pastille' + (enDirect ? ' active' : '')}>{enDirect ? t('direct') : t('actualisation')}</p>
            <ol>
              {ETAPES.map((e) => {
                const h = suivi?.historique?.find((x) => x.statut === e.id)
                return (
                  <li key={e.id} className={h ? 'fait' : ''}>
                    <Picto nom={e.icone} />
                    <span>{t(e.id)}</span>
                    {h && <time>{String(h.t).slice(11, 19)}</time>}
                  </li>
                )
              })}
            </ol>
            {suivi?.statut === 'illisible' && <p className="erreur">{t('illisibleSuivi')}</p>}
            {suivi?.statut === 'sans_voeu' && <p>{t('sansVoeuSuivi')}</p>}
            {suivi?.cadeaux?.length > 0 && (
              <ul className="cadeaux">
                {suivi.cadeaux.map((c, i) => (
                  <li key={i}>{c.fabrique ? jouet(c.fabrique) : t('plusEnStock', { jouet: jouet(c.demande) })}
                    {c.substitution && <small> {t('aLaPlace', { jouet: jouet(c.demande) })}</small>}</li>
                ))}
              </ul>
            )}
            {suivi?.km && <p className="distance">{t('depuis', { km: nombre(suivi.km) })}</p>}
            {suivi?.reponse && <Reponse l={{ ...suivi, id: envoi.id }} />}
          </>
        )}
      </aside>
    </section>
  )
}

/* ------------------------------------------------------------------ atelier */
function Atelier() {
  const [jeton, setJeton] = useState(lire('jeton'))
  if (!jeton) return <Connexion onJeton={(j) => { ecrire('jeton', j); setJeton(j) }} />
  return <Etabli jeton={jeton} sortir={() => { ecrire('jeton', null); setJeton(null) }} />
}

function Connexion({ onJeton }) {
  const { t } = useLangue()
  const [email, setEmail] = useState('lutin@example.com')
  const [mdp, setMdp] = useState('')
  const [erreur, setErreur] = useState('')
  const entrer = async (e) => {
    e.preventDefault(); setErreur('')
    const r = await fetch('/cognito/', {
      method: 'POST',
      headers: { 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': 'AWSCognitoIdentityProviderService.InitiateAuth' },
      body: JSON.stringify({ AuthFlow: 'USER_PASSWORD_AUTH', ClientId: __COGNITO_CLIENT_ID__, AuthParameters: { USERNAME: email, PASSWORD: mdp } }),
    })
    const d = await r.json()
    if (d.AuthenticationResult?.IdToken) onJeton(d.AuthenticationResult.IdToken)
    else setErreur(t('mauvaisMdp'))
  }
  return (
    <form className="badge-lutin" onSubmit={entrer}>
      <Picto nom="marteau" taille={40} />
      <h1>{t('entreeLutins')}</h1>
      <p>{t('entreeTexte')}</p>
      <label>{t('email')}<input value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
      <label>{t('motDePasse')}<input type="password" value={mdp} onChange={(e) => setMdp(e.target.value)} autoComplete="current-password" /></label>
      <button className="bouton">{t('entrer')}</button>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
    </form>
  )
}

function Etabli({ jeton, sortir }) {
  const { t, lg, ville } = useLangue()
  const [lettres, setLettres] = useState([])
  const [stats, setStats] = useState(null)
  const [demo, setDemo] = useState(null)
  const [vue, setVue] = useState(null)
  const [msg, setMsg] = useState('')
  const [choisie, setChoisie] = useState(null)
  const [vueAtelier, setVueAtelier] = useState('maison')
  const etroit = useEtroit()
  const [coulisses, setCoulisses] = useState(null)
  const [voirCoulisses, setVoirCoulisses] = useState(false)
  const rafraichir = useRef(null)
  const [vuePiece, setVuePiece] = useState(0)
  const doigt = useRef(null)
  const vivant = useRef(true)

  // Tableau : relu dès qu'un message arrive par le suivi en direct, sinon toutes les 5 s.
  const enDirect = useDirect('atelier=1', () => rafraichir.current?.())
  useEffect(() => {
    vivant.current = true
    let reveil = null
    rafraichir.current = () => { if (reveil) { reveil(); reveil = null } }
    ;(async () => {
      while (vivant.current) {
        try {
          const [l, s] = await Promise.all([api('/lettres', { jeton }), api('/stats', { jeton })])
          setLettres(l.lettres); setStats(s)
        } catch (e) { if (e.code === 401) return sortir() }
        await Promise.race([pause(enDirect ? 5000 : 1500), new Promise((r) => { reveil = r })])
        await pause(250)   // regroupe les messages qui arrivent en rafale
      }
    })()
    return () => { vivant.current = false }
  }, [jeton, enDirect])
  useEffect(() => {
    if (!voirCoulisses) return setCoulisses(null)
    let actif = true
    ;(async () => {
      while (actif) {
        try { setCoulisses(await api('/coulisses', { jeton })) } catch { /* on réessaie */ }
        await pause(3000)
      }
    })()
    return () => { actif = false }
  }, [voirCoulisses, jeton])
  const passages = useMemo(() => {
    const p = {}
    for (const l of lettres) for (const h of l.historique || []) if (!p[h.statut] || h.t > p[h.statut]) p[h.statut] = h.t
    return p
  }, [lettres])
  const basculerPause = async (role) => {
    try { setStats({ ...stats, ...(await api('/lutins/pause', { method: 'POST', jeton, body: JSON.stringify({ role, pause: !stats?.lutins?.[role] }) })) }) }
    catch (e) { setMsg(e.message) }
  }
  const reapprovisionner = async () => {
    try { const r = await api('/reserve/reappro', { method: 'POST', jeton }); setMsg(t('reapproFait', { n: r.reapprovisionnes })) }
    catch (e) { setMsg(e.message) }
    setTimeout(() => setMsg(''), 4000)
  }

  const parEtape = useMemo(() => {
    const g = {}
    for (const l of lettres) (g[l.statut] ||= []).push(l)
    return g
  }, [lettres])

  // Chaque clic est une nouvelle tournée de courrier : les lettres déjà traitées lors d'une
  // tournée précédente repassent par l'atelier, les doublons d'une même tournée restent écartés.
  const envoyerDemo = async () => {
    const toutes = await (await fetch(jeuDemo(lg))).json()
    const tournee = new Date().toISOString()
    const bilan = { fait: 0, total: toutes.length, nouvelles: 0, doublons: 0, erreurs: 0 }
    setDemo({ ...bilan })
    await Promise.all(toutes.map(async ({ prenom, age, ville, texte }, i) => {
      await pause(i * 150)
      try {
        const r = await api('/lettres', { method: 'POST', body: JSON.stringify({ prenom, age, ville, texte, tournee }) })
        r.deja_recue ? bilan.doublons++ : bilan.nouvelles++
      } catch { bilan.erreurs++ }
      bilan.fait++
      setDemo({ ...bilan })
    }))
    setMsg(t('bilanDemo', { n: bilan.nouvelles, d: bilan.doublons }) + (bilan.erreurs ? t('bilanErreurs', { e: bilan.erreurs }) : '') + '.')
    setTimeout(() => { setDemo(null); setMsg('') }, 6000)
  }
  const renvoyer = async () => {
    try { await api('/illisibles/relancer', { method: 'POST', jeton }); setMsg(t('renvoyees')) }
    catch (e) { setMsg(t('renvoiImpossible', { msg: e.message })) }
    setTimeout(() => setMsg(''), 4000)
  }

  const piece = PIECES.find((p) => p.id === choisie)
  useEffect(() => {
    if (!choisie) return
    const echap = (e) => e.key === 'Escape' && (vue ? setVue(null) : setChoisie(null))
    window.addEventListener('keydown', echap)
    return () => window.removeEventListener('keydown', echap)
  }, [choisie, vue])
  // Sur mobile : une pièce à la fois, choisie par onglet ou d'un geste du doigt.
  const allerA = (i) => {
    const k = (i + PIECES.length) % PIECES.length
    setVuePiece(k)
    if (choisie) { setVue(null); setChoisie(PIECES[k].id) }   // panneau ouvert : il suit la pièce affichée
  }
  const balayage = {
    onTouchStart: (e) => { doigt.current = e.touches[0].clientX },
    onTouchEnd: (e) => {
      if (doigt.current === null) return
      const dx = e.changedTouches[0].clientX - doigt.current
      doigt.current = null
      if (Math.abs(dx) > 50) allerA(vuePiece + (dx < 0 ? 1 : -1))
    },
  }
  const n = (s) => stats?.par_statut?.[s] || 0
  const aLAtelier = n('recue') + n('lue') + n('fabrication') + n('emballee')
  // Ce que montre le panneau latéral : une pièce, les illisibles, la réserve, ou les lettres d'une ville.
  const villePanneau = typeof choisie === 'string' && choisie.startsWith('ville:') ? choisie.slice(6) : null
  const lettresPanneau = piece ? parEtape[piece.id] || []
    : choisie === 'illisible' ? parEtape.illisible || []
    : villePanneau ? lettres.filter((l) => l.ville === villePanneau) : []
  const titrePanneau = piece ? t(piece.cle) : choisie === 'illisible' ? t('illisibles') : choisie === 'reserve' ? t('reserve')
    : villePanneau ? t('lettresDe', { ville: ville(villePanneau) }) : ''
  const fermerPanneau = () => { setChoisie(null); setVue(null) }
  const ouvrir = (id) => { setVue(null); setChoisie(id === choisie && !etroit ? null : id) }

  return (
    <section className={'atelier' + (choisie && !etroit ? ' avec-panneau' : '')}>
      <div className="registre">
        <p>
          <b>{stats?.total ?? '…'}</b> {t('registre1')} <b>{aLAtelier}</b> {t('registre2')}{' '}
          <b className="or">{n('traineau')}</b> {t('registre3')}
        </p>
        <span className="espace" />
        <button className="bouton" disabled={!!demo} onClick={envoyerDemo}>
          {demo ? t('postees', { fait: demo.fait, total: demo.total }) : t('posterDemo')}
        </button>
        <button className="lien clair" onClick={sortir}>{t('sortir')}</button>
      </div>

      <div className="barre-vues">
        <div className="vues" role="tablist">
          <button role="tab" aria-selected={vueAtelier === 'maison'} className={vueAtelier === 'maison' ? 'active' : ''} onClick={() => setVueAtelier('maison')}>{t('vueMaison')}</button>
          <button role="tab" aria-selected={vueAtelier === 'tournee'} className={vueAtelier === 'tournee' ? 'active' : ''} onClick={() => setVueAtelier('tournee')}>{t('vueTournee')}</button>
        </div>
        {vueAtelier === 'maison' && (
          <button className={'bascule' + (voirCoulisses ? ' active' : '')} aria-pressed={voirCoulisses} onClick={() => setVoirCoulisses(!voirCoulisses)}>{t('coulisses')}</button>
        )}
        <span className="espace" />
        <span className={'pastille' + (enDirect ? ' active' : '')}>{enDirect ? t('direct') : t('actualisation')}</span>
      </div>
      {msg && <p className="info" role="status">{msg}</p>}

      {vueAtelier === 'maison' && (
        <>
          {etroit && (
            <div className="onglets" role="tablist">
              {PIECES.map((p, i) => (
                <button key={p.id} role="tab" aria-selected={i === vuePiece} className={i === vuePiece ? 'actif' : ''} onClick={() => allerA(i)}>
                  <Picto nom={ETAPES[i].icone} taille={22} /><b>{parEtape[p.id]?.length || 0}</b>
                  <span className="sr">{t(p.cle)}</span>
                </button>
              ))}
            </div>
          )}
          <div className="cadre-fresque" {...(etroit ? balayage : {})}>
            <Fresque parEtape={parEtape} illisibles={stats?.file_illisibles || 0} stock={stats?.stock || []} etroit={etroit} vue={vuePiece}
              lutins={stats?.lutins || {}} coulisses={coulisses} passages={passages} choisie={choisie} choisir={ouvrir} />
          </div>
          {!choisie && <p className="discret aide">{t('aide')}</p>}
        </>
      )}
      {vueAtelier === 'tournee' && <Carte lettres={lettres} voirLettres={(v) => ouvrir('ville:' + v)} />}

      {choisie && (
        <aside className="tiroir" aria-label={titrePanneau}>
          <header>
            {vue ? <button className="lien" onClick={() => setVue(null)}>← {titrePanneau}</button>
              : <h2>{titrePanneau}{choisie !== 'reserve' && <b>{choisie === 'illisible' ? stats?.file_illisibles ?? 0 : lettresPanneau.length}</b>}</h2>}
            <button className="fermer" onClick={fermerPanneau} aria-label={t('fermer')}>×</button>
          </header>
          <div className="tiroir-corps">
            {vue ? <FicheLettre lettre={lettres.find((l) => l.id === vue.id) || vue} jeton={jeton} /> : (
              <>
                {(choisie === 'lue' || choisie === 'traineau') && (
                  <div className="panne">
                    <button className="bouton secondaire" onClick={() => basculerPause(choisie === 'lue' ? 'lecteur' : 'traineau')}>
                      {choisie === 'lue' ? t(stats?.lutins?.lecteur ? 'reveilLecteurs' : 'pauseLecteurs') : t(stats?.lutins?.traineau ? 'reveilTraineau' : 'pauseTraineau')}
                    </button>
                    <p className="discret">{t('pauseExplication')}</p>
                  </div>
                )}
                {choisie === 'illisible' && (
                  <>
                    <p className="discret">{t('illisiblesTexte')}</p>
                    {stats?.file_illisibles > 0 && <button className="bouton" onClick={renvoyer}>{t('renvoyer')}</button>}
                  </>
                )}
                {choisie === 'reserve' && <><Reserve stock={stats?.stock || []} /><button className="bouton secondaire" onClick={reapprovisionner}>{t('reappro')}</button></>}
                {choisie !== 'reserve' && !lettresPanneau.length && <p className="discret">{t('aucune')}</p>}
                <div className="etiquettes">{lettresPanneau.slice(0, 80).map((l) => <Etiquette key={l.id} l={l} ouvrir={setVue} />)}</div>
                {lettresPanneau.length > 80 && <p className="discret">{t('etPlus', { n: lettresPanneau.length - 80 })}</p>}
                {piece?.id === 'lue' && parEtape.sans_voeu?.length > 0 && (
                  <p className="sans-voeu">{t('sansJouet')}{parEtape.sans_voeu.map((l, i) => <React.Fragment key={l.id}>{i > 0 && ', '}<button className="lien" onClick={() => setVue(l)}>{l.prenom} ({ville(l.ville)})</button></React.Fragment>)}.</p>
                )}
              </>
            )}
          </div>
        </aside>
      )}
    </section>
  )
}

// Une lettre à l'atelier : étiquette kraft, avec le cachet de sa ville.
function Etiquette({ l, ouvrir }) {
  const { t, jouet, nombre, ville } = useLangue()
  const objets = l.cadeaux?.length
    ? l.cadeaux.map((c) => (c.fabrique ? jouet(c.fabrique) + (c.substitution ? ' ' + t('remplacement') : '') : t('ruptureDe', { jouet: jouet(c.demande) })))
    : (l.voeux || []).map((v) => jouet(v.nom))
  return (
    <button className="etiquette" onClick={() => ouvrir(l)} aria-label={t('lettreDe', { prenom: l.prenom, age: l.age, ville: ville(l.ville) })}>
      <Cachet ville={ville(l.ville)} date={dateCachet(l.recue_le)} taille={46} encre="encre" ondes={false} id={l.id} />
      <span className="qui"><strong>{l.prenom}</strong>{t('ageVille', { age: l.age, ville: ville(l.ville) })}</span>
      {objets.length > 0 && <span className="objets">{objets.slice(0, 3).join(', ')}</span>}
      <span className="notes">
        {l.langue && !['fr', 'en'].includes(l.langue) && <span>{t('lettreEn', { lg: l.langue })}</span>}
        {l.ton && l.ton !== 'NEUTRAL' && l.ton !== 'inconnu' && <span className={l.ton === 'NEGATIVE' ? 'triste' : ''}>{t('ton' + l.ton)}</span>}
        {l.km && <span>{nombre(l.km)} km</span>}
        {l.dessin && <span>{t('avecDessin')}</span>}
      </span>
    </button>
  )
}

function Reserve({ stock }) {
  const { t, jouet } = useLangue()
  return (
    <div className="reserve">
      <h2><Picto nom="caisse" taille={26} />{t('reserve')}</h2>
      <ul>
        {stock.map((s) => {
          const q = Number(s.quantite), i = Math.max(1, Number(s.initial))
          return (
            <li key={s.id} className={q === 0 ? 'rupture' : ''}>
              <span>{jouet(s.nom)}</span>
              <span className="compte">{q === 0 ? t('rupture') : t('surStock', { q, i })}</span>
              <span className="jauge"><i style={{ width: `${(q / i) * 100}%` }} /></span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// La réponse du Père Noël : texte (Bedrock ou modèle de secours) et voix (Polly).
function Reponse({ l }) {
  const { t } = useLangue()
  if (!l?.reponse) return null
  return (
    <section className="reponse">
      <h3>{t('reponseTitre')}</h3>
      <p className="reponse-texte">{l.reponse}</p>
      {l.reponse_audio_octets > 0 && <audio controls preload="none" src={`/api/reponse/${l.id}/audio`}>{t('reponseAudio')}</audio>}
      {l.reponse_source === 'modele' && <p className="reponse-note">{t('reponseSecours')}</p>}
      {l.reponse_emulee && l.reponse_audio_octets > 0 && <p className="reponse-note">{t('reponseMuette')}</p>}
    </section>
  )
}

function FicheLettre({ lettre, jeton }) {
  const { t, jouet, nombre, ville } = useLangue()
  const [img, setImg] = useState(null)
  useEffect(() => {
    if (!lettre.dessin) return
    let url
    api(`/lettres/${lettre.id}/dessin`, { jeton }).then((b) => { url = URL.createObjectURL(b); setImg(url) }).catch(() => {})
    return () => url && URL.revokeObjectURL(url)
  }, [lettre.id])
  const statut = (s) => (ETAPES.some((e) => e.id === s) || ['illisible', 'sans_voeu'].includes(s) ? t(s) : s)
  return (
    <article className="fiche-lettre">
      <div className="lettre mini-lettre">
        <div className="cachet-fiche"><Cachet ville={ville(lettre.ville)} date={dateCachet(lettre.recue_le)} taille={70} id={'d' + lettre.id} /></div>
        <p className="manuscrit">{lettre.extrait}</p>
        {img && <img className="dessin-joint" src={img} alt={t('dessinDe', { prenom: lettre.prenom })} />}
      </div>
      <dl className="fiche">
        <dt>{t('ouEnEst')}</dt><dd>{statut(lettre.statut)}</dd>
        {lettre.langue && <><dt>{t('lecture')}</dt><dd>{t('lectureVal', { lg: lettre.langue, ton: t('ton' + lettre.ton) === 'ton' + lettre.ton ? t('tonInconnu') : t('ton' + lettre.ton) })}</dd></>}
        {lettre.phrases_cles?.length > 0 && <><dt>{t('phrases')}</dt><dd>{lettre.phrases_cles.join(', ')}</dd></>}
        {lettre.cadeaux?.length > 0 && <><dt>{t('cadeaux')}</dt><dd>{lettre.cadeaux.map((c) => (c.fabrique ? jouet(c.fabrique) : t('ruptureDe', { jouet: jouet(c.demande) }))).join(', ')}</dd></>}
        {lettre.km && <><dt>{t('tournee')}</dt><dd>{t('tourneeVal', { km: nombre(lettre.km), h: nombre(lettre.duree_h), src: t(lettre.source_geo) })}</dd></>}
        <dt>{t('etapes')}</dt><dd>{(lettre.historique || []).map((h) => t('etapeA', { etape: statut(h.statut), t: String(h.t).slice(11, 19) })).join(', ')}</dd>
      </dl>
      <Reponse l={lettre} />
    </article>
  )
}
