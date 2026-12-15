import React, { useEffect, useMemo, useRef, useState } from 'react'
import CARTE from './carte-monde.json'
import COORDS from './villes-coords.json'
import { useLangue } from './i18n.js'

/* Carte de la tournée : le monde en projection Equal Earth (Natural Earth, domaine public),
   une courbe par ville livrée depuis Rovaniemi. Survol et clic sur une ville, zoom par
   région, légende, fiche de la ville et tableau des distances. */

const rad = (d) => (d * Math.PI) / 180
// Projection Equal Earth (Šavrič, Patterson, Jenny, 2018), comme le fond de carte.
const [A1, A2, A3, A4, M] = [1.340264, -0.081106, 0.000893, 0.003796, Math.sqrt(3) / 2]
const projeter = ([lon, lat]) => {
  const th = Math.asin(M * Math.sin(rad(lat))), t2 = th * th, t6 = t2 * t2 * t2
  const x = (rad(lon) * Math.cos(th)) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)))
  const y = th * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))
  return [(x + CARTE.xmax) * CARTE.k, (CARTE.ytop - y) * CARTE.k]
}
const volOiseau = ([a, b], [c, d]) =>
  2 * 6371 * Math.asin(Math.sqrt(Math.sin(rad(d - b) / 2) ** 2 + Math.cos(rad(b)) * Math.cos(rad(d)) * Math.sin(rad(c - a) / 2) ** 2))

// Régions de zoom : cadre calculé en projetant une grille de points de la région.
const REGIONS = {
  zMonde: null,
  zEurope: [-25, 45, 34, 72], zAfrique: [-20, 55, -36, 38], zAmeriques: [-130, -30, -40, 66], zAsie: [55, 180, -48, 58],
}
const PLEIN = [0, 0, CARTE.largeur, CARTE.hauteur]
function cadre(region) {
  const r = REGIONS[region]
  if (!r) return PLEIN
  const [lo0, lo1, la0, la1] = r, xs = [], ys = []
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
    const [x, y] = projeter([lo0 + ((lo1 - lo0) * i) / 8, la0 + ((la1 - la0) * j) / 8]); xs.push(x); ys.push(y)
  }
  let [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const ratio = CARTE.largeur / CARTE.hauteur   // garder les proportions de la carte
  if ((x1 - x0) / (y1 - y0) < ratio) { const w = (y1 - y0) * ratio, c = (x0 + x1) / 2; x0 = c - w / 2; x1 = c + w / 2 }
  else { const h = (x1 - x0) / ratio, c = (y0 + y1) / 2; y0 = c - h / 2; y1 = c + h / 2 }
  return [x0, y0, x1 - x0, y1 - y0]
}
const reduit = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function Carte({ lettres, voirLettres }) {
  const { t, nombre, ville, jouet } = useLangue()
  const [region, setRegion] = useState('zMonde')
  const [vb, setVb] = useState(PLEIN)
  const [survol, setSurvol] = useState(null)
  const [choix, setChoix] = useState(null)
  const anim = useRef(null)
  const depart = COORDS.Rovaniemi
  const [dx, dy] = projeter(depart)

  // zoom animé vers la région choisie
  useEffect(() => {
    const cible = cadre(region), debut = vb, t0 = performance.now(), duree = reduit() ? 0 : 450
    cancelAnimationFrame(anim.current)
    const pas = (now) => {
      const k = duree ? Math.min(1, (now - t0) / duree) : 1, e = 1 - (1 - k) ** 3
      setVb(debut.map((v, i) => v + (cible[i] - v) * e))
      if (k < 1) anim.current = requestAnimationFrame(pas)
    }
    anim.current = requestAnimationFrame(pas)
    return () => cancelAnimationFrame(anim.current)
  }, [region])

  const villes = useMemo(() => {
    const g = {}
    for (const l of lettres) {
      if (l.statut !== 'traineau' || !COORDS[l.ville]) continue
      const v = (g[l.ville] ||= { ville: l.ville, n: 0, km: Number(l.km) || 0, h: Number(l.duree_h) || 0, prenoms: [], cadeaux: {}, langues: {} })
      v.n++
      v.prenoms.push(l.prenom)
      for (const c of l.cadeaux || []) if (c.fabrique) v.cadeaux[c.fabrique] = (v.cadeaux[c.fabrique] || 0) + 1
      if (l.langue) v.langues[l.langue] = (v.langues[l.langue] || 0) + 1
    }
    return Object.values(g).map((v) => {
      const vol = volOiseau(depart, COORDS[v.ville])
      return { ...v, vol, ratio: v.km / vol, xy: projeter(COORDS[v.ville]) }
    }).sort((a, b) => b.n - a.n).map((v, rang) => ({ ...v, rang }))
  }, [lettres])

  const max = Math.max(1, ...villes.map((v) => v.n))
  const echelle = vb[2] / CARTE.largeur       // taille des repères indépendante du zoom
  const rayon = (n) => (4 + (7 * n) / max) * echelle
  const actif = survol || choix
  const fiche = villes.find((v) => v.ville === (choix || survol))
  const totalKm = villes.reduce((s, v) => s + v.km * v.n, 0)
  const ratioMoyen = villes.length ? villes.reduce((s, v) => s + v.ratio, 0) / villes.length : 0
  const virgule = (x) => x.toFixed(2).replace('.', t('virgule'))
  const choisir = (v) => setChoix(choix === v ? null : v)

  return (
    <div className="carte">
      <div className="carte-zone">
        <div className="regions" role="group" aria-label={t('carteTitre')}>
          {Object.keys(REGIONS).map((r) => (
            <button key={r} className={region === r ? 'active' : ''} aria-pressed={region === r} onClick={() => setRegion(r)}>{t(r)}</button>
          ))}
        </div>
        <svg className="carte-svg" viewBox={vb.join(" ")} role="img" aria-label={t('carteTitre')} onClick={() => setChoix(null)}>
          <rect x={-2000} y={-2000} width={6000} height={6000} fill="#d8e6ec" />
          {CARTE.pays.map((p) => <path key={p.id} d={p.d} className={'pays' + (p.id === 'FIN' ? ' finlande' : '')} />)}
          {villes.map((v) => {
            const [x, y] = v.xy, d = Math.hypot(x - dx, y - dy), mx = (dx + x) / 2, my = Math.min(dy, y) - d * 0.22
            const etat = !actif ? '' : actif === v.ville ? ' en-avant' : ' en-retrait'
            return <path key={'r' + v.ville} d={`M${dx} ${dy}Q${mx} ${my} ${x} ${y}`} className={'route' + etat}
              strokeWidth={(1 + (2.5 * v.n) / max) * echelle} strokeDasharray={`${4 * echelle} ${4 * echelle}`} />
          })}
          {villes.map((v) => {
            const [x, y] = v.xy, r = rayon(v.n), sel = choix === v.ville
            return (
              <g key={v.ville} transform={`translate(${x} ${y})`} className={'ville' + (sel ? ' choisie' : '') + (actif && actif !== v.ville ? ' en-retrait' : '')}
                tabIndex={0} role="button" aria-label={`${ville(v.ville)} : ${t('ficheLettres', { n: v.n })}`}
                onMouseEnter={() => setSurvol(v.ville)} onMouseLeave={() => setSurvol(null)} onFocus={() => setSurvol(v.ville)} onBlur={() => setSurvol(null)}
                onClick={(e) => { e.stopPropagation(); choisir(v.ville) }}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), choisir(v.ville))}>
                <circle r={r + 8 * echelle} className="zone" />
                <circle r={r} className="point" />
                {sel && <circle r={r + 4 * echelle} className="anneau" strokeWidth={2.5 * echelle} />}
                {(actif === v.ville || (!actif && v.rang < 3)) && (
                  <text x={(x > vb[0] + vb[2] * 0.8 ? -1 : 1) * (r + 6 * echelle)} y={4 * echelle} textAnchor={x > vb[0] + vb[2] * 0.8 ? 'end' : 'start'}
                    className="etiquette-ville" fontSize={13 * echelle} strokeWidth={4 * echelle}>{ville(v.ville)} ({v.n})</text>
                )}
              </g>
            )
          })}
          <g transform={`translate(${dx} ${dy}) scale(${echelle})`} className="depart">
            <path d="M0 -14l4 9 10 1-7.5 6.5 2.5 10L0 7l-9 5.5 2.5-10L-14-4l10-1z" className="etoile-depart" />
            <text x="-18" y="5" textAnchor="end" className="etiquette-ville">Rovaniemi</text>
          </g>
        </svg>
        <div className="legende" aria-label={t('legende')}>
          <p><svg width="18" height="18" viewBox="-15 -15 30 30" aria-hidden="true"><path d="M0 -14l4 9 10 1-7.5 6.5 2.5 10L0 7l-9 5.5 2.5-10L-14-4l10-1z" className="etoile-depart" /></svg>{t('legDepart')}</p>
          <p>
            <svg width="46" height="22" viewBox="0 0 46 22" aria-hidden="true">
              <circle cx="6" cy="11" r="4" className="point" /><circle cx="20" cy="11" r="7" className="point" /><circle cx="36" cy="11" r="10" className="point" />
            </svg>
            {t('legTaille')} (1 → {max})
          </p>
          <p><svg width="46" height="10" viewBox="0 0 46 10" aria-hidden="true"><path d="M2 5H44" className="route" strokeWidth="2" strokeDasharray="4 4" /></svg>{t('legTrajet')}</p>
          <p><svg width="22" height="22" viewBox="-11 -11 22 22" aria-hidden="true"><circle r="5" className="point" /><circle r="9" className="anneau" strokeWidth="2" /></svg>{t('legChoix')}</p>
        </div>
      </div>

      <div className="carte-fiche" aria-live="polite">
        {!fiche && (
          <>
            <h2>{t('carteTitre')}</h2>
            {!villes.length ? <p className="discret">{t('carteVide')}</p> : (
              <>
                <p>{t('carteResume', { v: villes.length, l: villes.reduce((s, v) => s + v.n, 0), km: nombre(Math.round(totalKm)) })}</p>
                <p className="discret">{t('carteExplication', { ratio: ratioMoyen ? virgule(ratioMoyen) : '…' })}</p>
                <p className="discret">{t('carteChoisir')}</p>
              </>
            )}
          </>
        )}
        {fiche && (
          <>
            <h2>{ville(fiche.ville)}</h2>
            <p className="fiche-n">{t('ficheLettres', { n: fiche.n })}</p>
            <dl className="fiche">
              <dt>{t('ficheRoute')}</dt><dd>{nombre(Math.round(fiche.km))} km</dd>
              <dt>{t('ficheVol')}</dt><dd>{nombre(Math.round(fiche.vol))} km</dd>
              <dt>{t('ficheRatio')}</dt><dd>{virgule(fiche.ratio)}</dd>
              {fiche.h > 0 && <><dt>{t('ficheDuree')}</dt><dd>{nombre(fiche.h)} h</dd></>}
              <dt>{t('fichePrenoms')}</dt><dd>{[...new Set(fiche.prenoms)].slice(0, 12).join(', ')}{fiche.prenoms.length > 12 ? '…' : ''}</dd>
              <dt>{t('ficheCadeaux')}</dt><dd>{Object.entries(fiche.cadeaux).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c, k]) => `${jouet(c)} (${k})`).join(', ') || '…'}</dd>
              <dt>{t('ficheLangues')}</dt><dd>{Object.entries(fiche.langues).map(([l, k]) => `${l} (${k})`).join(', ') || '…'}</dd>
            </dl>
            <button className="bouton secondaire" onClick={() => voirLettres(fiche.ville)}>{t('voirLettres', { ville: ville(fiche.ville) })}</button>
          </>
        )}
        {villes.length > 0 && (
          <details className="distances">
            <summary>{t('voirTableau')}</summary>
            <table>
              <thead><tr><th>{t('carteVille')}</th><th>{t('carteLettres')}</th><th>{t('carteRoute')}</th><th>{t('carteVol')}</th><th>{t('carteRatio')}</th></tr></thead>
              <tbody>
                {villes.map((v) => (
                  <tr key={v.ville} className={choix === v.ville ? 'choisie' : ''} onClick={() => choisir(v.ville)}
                    onMouseEnter={() => setSurvol(v.ville)} onMouseLeave={() => setSurvol(null)}>
                    <td>{ville(v.ville)}</td><td>{v.n}</td><td>{nombre(Math.round(v.km))}</td><td>{nombre(Math.round(v.vol))}</td><td>{virgule(v.ratio)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        )}
        <p className="credit">{t('carteCredit')}</p>
      </div>
    </div>
  )
}
