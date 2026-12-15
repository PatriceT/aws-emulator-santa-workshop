import React, { useEffect, useRef, useState } from 'react'
import { useLangue } from './i18n.js'

/* La maison des lutins, vue en coupe : une pièce par étape du traitement d'une lettre.
   Tout est dessiné ici (SVG), sans image externe. Les objets de chaque pièce suivent le
   nombre de lettres qui s'y trouvent, et une lettre qui change d'étape traverse le câble. */

export const PIECES = [
  { id: 'recue', cle: 'pieceRecue', x: 40 },
  { id: 'lue', cle: 'pieceLue', x: 344 },
  { id: 'fabrication', cle: 'pieceFabrication', x: 648 },
  { id: 'emballee', cle: 'pieceEmballee', x: 952 },
  { id: 'traineau', cle: 'pieceTraineau', x: 1256 },
]
const L = 304            // largeur d'une pièce
const SOL = 650          // niveau du plancher
const CABLE = 238        // hauteur du câble de transport
const BOIS = '#8a5a35', BOIS_FONCE = '#5e3b22', MUR = '#f1dfbf', MUR_OMBRE = '#e2c99f'
const ROUGE = '#c0182b', SAPIN = '#1d4a37', OR = '#e3b23c', NEIGE = '#fbfcfb', NUIT = '#17233b'

const nb = (n, max) => Math.min(n || 0, max)

// Cachet de la poste : double cercle, ville en arc, date au centre, ondulations d'oblitération.
export function Cachet({ ville, date, taille = 84, encre = 'rouge', ondes = true, id }) {
  const arc = `arc-${id || ville}-${taille}`
  return (
    <svg className={'cachet ' + encre} width={ondes ? taille * 1.9 : taille} height={taille} viewBox={`0 0 ${ondes ? 190 : 100} 100`} aria-hidden="true">
      <defs><path id={arc} d="M18 50a32 32 0 0 1 64 0" /></defs>
      <circle cx="50" cy="50" r="46" fill="none" strokeWidth="3" />
      <circle cx="50" cy="50" r="37" fill="none" strokeWidth="1.5" />
      <text className="cachet-ville"><textPath href={`#${arc}`} startOffset="50%" textAnchor="middle"
        {...(ville.length > 11 ? { textLength: 96, lengthAdjust: 'spacingAndGlyphs' } : {})}>{ville.toUpperCase()}</textPath></text>
      <text x="50" y="62" textAnchor="middle" className="cachet-date">{date}</text>
      {ondes && [30, 44, 58, 72].map((y) => (
        <path key={y} d={`M98 ${y}q11 -7 22 0t22 0t22 0t22 0`} fill="none" strokeWidth="2.5" />
      ))}
    </svg>
  )
}

/* ------------------------------------------------------------------ un lutin */
function Lutin({ x, y, bonnet = ROUGE, tunique = '#2f7a50', main, lunettes, casquette, travaille, dort, sens = 1, echelle = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${sens * echelle} ${echelle})`} className={'lutin' + (travaille && !dort ? ' actif' : '') + (dort ? ' dort' : '')}>
      <ellipse cx="0" cy="2" rx="26" ry="5" fill="#0000001f" />
      {/* jambes et chaussures pointues */}
      <rect x="-12" y="-30" width="9" height="28" fill="#7a2a1f" />
      <rect x="3" y="-30" width="9" height="28" fill="#7a2a1f" />
      <path d="M-14 -4h13v6h-13q-8 0-6-6z" fill={BOIS_FONCE} />
      <path d="M1 -4h13q8 0 4 6h-17z" fill={BOIS_FONCE} />
      {/* tunique à dents de scie */}
      <path d="M-20 -72q20-8 40 0l4 44l-8-6l-8 6l-8-6l-8 6l-8-6l-8 6z" fill={tunique} />
      <rect x="-20" y="-50" width="40" height="7" fill="#2b1d12" />
      <rect x="-5" y="-51" width="10" height="9" fill="none" stroke={OR} strokeWidth="2.5" />
      {/* bras arrière */}
      <path d="M-18 -68q-12 14-10 30" stroke={tunique} strokeWidth="9" strokeLinecap="round" fill="none" />
      {/* tête */}
      <path d="M-17 -92l-9-6l7 12z M17 -92l9-6l-7 12z" fill="#f0c39c" />
      <circle cx="0" cy="-90" r="17" fill="#f6d2b0" />
      <circle cx="-9" cy="-84" r="4" fill="#f2a3a0" opacity=".7" />
      <circle cx="9" cy="-84" r="4" fill="#f2a3a0" opacity=".7" />
      {dort ? (
        <path d="M-9 -91q3 3 6 0M3 -91q3 3 6 0" stroke="#2b1d12" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      ) : (<><circle cx="-6" cy="-91" r="2" fill="#2b1d12" /><circle cx="6" cy="-91" r="2" fill="#2b1d12" /></>)}
      <path d="M-5 -82q5 4 10 0" stroke="#2b1d12" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      {lunettes && <g stroke="#2b1d12" strokeWidth="1.6" fill="#ffffff66"><circle cx="-6" cy="-91" r="5" /><circle cx="6" cy="-91" r="5" /><path d="M-1 -91h2" /></g>}
      {/* bonnet ou casquette de facteur */}
      {casquette ? (
        <g><path d="M-18 -101q18-14 36 0v5h-36z" fill="#24406e" /><path d="M-4 -96h26l-4 4h-22z" fill="#15294a" /><rect x="-4" y="-106" width="8" height="5" fill={OR} /></g>
      ) : (
        <g>
          <path d="M-19 -100q4-26 26-30q22 0 30 22q-10-8-20-6q-6-6-12 8z" fill={bonnet} />
          <circle cx="38" cy="-106" r="6" fill={NEIGE} />
          <rect x="-20" y="-104" width="40" height="8" rx="4" fill={NEIGE} />
        </g>
      )}
      {dort && <g className="zzz" transform={`scale(${sens} 1)`}><text x="20" y="-118">z</text><text x="32" y="-134" fontSize="22">Z</text></g>}
      {/* bras avant, qui travaille */}
      <g className="bras">
        <path d="M16 -68q14 10 20 26" stroke={tunique} strokeWidth="9" strokeLinecap="round" fill="none" />
        <circle cx="37" cy="-41" r="5" fill="#f6d2b0" />
        {main === 'marteau' && <g><rect x="35" y="-70" width="4" height="30" fill={BOIS} /><rect x="28" y="-76" width="18" height="9" rx="2" fill="#5b6470" /></g>}
        {main === 'lettre' && <g transform="rotate(-12 40 -48)"><rect x="30" y="-66" width="26" height="20" fill="#fff" stroke="#c9b8e6" /><path d="M34 -60h18M34 -55h14M34 -50h16" stroke="#7d6bb0" strokeWidth="1.2" /></g>}
        {main === 'ruban' && <g><circle cx="44" cy="-46" r="8" fill="none" stroke={ROUGE} strokeWidth="4" /><path d="M44 -38q6 10 0 18" stroke={ROUGE} strokeWidth="3" fill="none" /></g>}
        {main === 'liste' && <g><rect x="34" y="-64" width="14" height="40" fill="#fffaf0" stroke="#d6c39f" /><path d="M37 -58h8M37 -53h8M37 -48h6M37 -43h8M37 -38h5" stroke="#7a6a4a" strokeWidth="1" /></g>}
      </g>
    </g>
  )
}

/* ------------------------------------------------------------------ petits objets */
const Enveloppe = ({ x, y, r = 0, c = '#fffaf0' }) => (
  <g transform={`translate(${x} ${y}) rotate(${r})`}>
    <rect x="-13" y="-9" width="26" height="18" fill={c} stroke="#c8b590" />
    <path d="M-13 -9l13 10l13-10" fill="none" stroke="#c8b590" />
    <rect x="6" y="-7" width="5" height="6" fill={ROUGE} />
  </g>
)
const COULEURS_PAQUETS = [ROUGE, '#2f7a50', OR, '#24406e', '#b04a8a', '#e07b39']
const Paquet = ({ x, y, w = 30, h = 24, i = 0 }) => {
  const c = COULEURS_PAQUETS[i % COULEURS_PAQUETS.length]
  const ruban = c === OR ? ROUGE : i % 2 ? NEIGE : OR
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-w / 2} y={-h} width={w} height={h} fill={c} />
      <rect x={-3} y={-h} width="6" height={h} fill={ruban} />
      <rect x={-w / 2} y={-h / 2 - 3} width={w} height="6" fill={ruban} />
      <path d={`M0 ${-h}q-10-10-12 0zM0 ${-h}q10-10 12 0z`} fill={ruban} />
    </g>
  )
}
function Jouet({ x, y, i }) {
  const k = i % 5
  if (k === 0) return <g transform={`translate(${x} ${y})`}><circle cy="-11" r="11" fill={ROUGE} /><path d="M-11 -11h22M0 -22v22" stroke={NEIGE} strokeWidth="2" /></g>
  if (k === 1) return <g transform={`translate(${x} ${y})`}><rect x="-14" y="-18" width="28" height="14" fill="#24406e" /><rect x="-2" y="-28" width="12" height="10" fill="#24406e" /><circle cx="-8" cy="-3" r="4" fill="#222" /><circle cx="8" cy="-3" r="4" fill="#222" /></g>
  if (k === 2) return <g transform={`translate(${x} ${y})`}><circle cy="-10" r="10" fill="#b07a45" /><circle cy="-26" r="8" fill="#b07a45" /><circle cx="-6" cy="-32" r="3.5" fill="#b07a45" /><circle cx="6" cy="-32" r="3.5" fill="#b07a45" /></g>
  if (k === 3) return <g transform={`translate(${x} ${y})`}><rect x="-12" y="-24" width="24" height="24" fill={OR} /><text y="-7" textAnchor="middle" fontSize="15" fontWeight="700" fill={SAPIN}>A</text></g>
  return <g transform={`translate(${x} ${y})`}><path d="M-12 0l12-26l12 26z" fill="#2f7a50" /><rect x="-2" y="-2" width="4" height="4" fill={BOIS} /></g>
}

/* ------------------------------------------------------------------ coulisses */
// Ce qui travaille dans chaque pièce, et les chiffres lus en direct dans les services AWS.
const CHAINES = {
  recue: ['API Gateway → Lambda poste', 'DynamoDB, S3, SQS'],
  lue: ['SQS → Lambda tri → Step Functions', 'Lutin lecteur : Comprehend'],
  fabrication: ['Step Functions (Map) → Lambda', 'DynamoDB : stock conditionnel'],
  emballee: ['Step Functions → DynamoDB', 'Flux DynamoDB → CloudWatch'],
  traineau: ['Lutin : Amazon Location', 'EventBridge → Lambda → SES'],
}
function lignesCoulisses(id, c, { t, nombre, n, lutins, enRupture, illisibles, passages }) {
  const m = c.mesures || {}
  const depuis = passages[id] ? Math.max(0, Math.round((Date.now() - new Date(passages[id]).getTime()) / 1000)) : null
  const passage = depuis === null || depuis > 3600 ? t('aucunPassage') : t('dernierPassage', { s: depuis })
  const cw = (s) => nombre(m.cloudwatch_5min?.[s] ?? 0)
  const l = {
    recue: [t('cFileSqs', { v: m.sqs_boite?.visibles ?? '?', c: m.sqs_boite?.en_cours ?? '?' }), t('cDlq', { n: m.sqs_illisibles?.visibles ?? illisibles })],
    lue: [t('cSfnCours', { n: m.sfn_en_cours ?? '?' }), t('cLutins', { etat: t(lutins.lecteur ? 'enPause' : 'auTravail') })],
    fabrication: [t('cRuptures', { n: enRupture }), t('cCw', { n: cw('fabrication') })],
    emballee: [t('cCw', { n: cw('emballee') }), t('cWs', { n: m.connexions_direct ?? '?' })],
    traineau: [t('cSes', { n: nombre(m.ses_envoyes_24h ?? 0) }), t('cJournal', { n: m.sqs_journal?.visibles ?? '?' }), t('cLutinsT', { etat: t(lutins.traineau ? 'enPause' : 'auTravail') })],
  }[id]
  return { chaine: CHAINES[id], lignes: [...l, passage], erreurs: Object.keys(c.erreurs || {}).length }
}
function Coulisse({ p, lignes }) {
  const h = 32 + (lignes.chaine.length + lignes.lignes.length) * 19
  return (
    <g className="coulisse" pointerEvents="none">
      <rect x={p.x + 12} y="246" width={L - 24} height={h} rx="6" />
      {lignes.chaine.map((c, i) => <text key={'c' + i} x={p.x + 26} y={270 + i * 19} className="coulisse-chaine">{c}</text>)}
      {lignes.lignes.map((c, i) => <text key={'l' + i} x={p.x + 26} y={270 + (lignes.chaine.length + i) * 19 + 6} className="coulisse-ligne">{c}</text>)}
    </g>
  )
}

/* ------------------------------------------------------------------ une pièce */
function Piece({ p, n, actif, choisir, children, cheminee }) {
  const { t } = useLangue()
  const titre = t(p.cle)
  const x = p.x, cx = x + L / 2
  const ouvrir = () => choisir(p.id)
  return (
    <g className={'piece' + (actif ? ' choisie' : '')} role="button" tabIndex={0} aria-label={t('pieceAria', { titre, n })}
      onClick={ouvrir} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), ouvrir())}>
      {/* toit à pignon, enneigé */}
      {cheminee && <g><rect x={x + 210} y="78" width="34" height="70" fill="#8c3b2b" /><rect x={x + 204} y="70" width="46" height="12" fill={NEIGE} />
        <g className={'fumee' + (n ? ' active' : '')}><circle cx={x + 227} cy="54" r="10" /><circle cx={x + 240} cy="32" r="13" /><circle cx={x + 258} cy="8" r="16" /></g></g>}
      <path d={`M${x - 18} 210L${cx} 98L${x + L + 18} 210z`} fill="#7a2a22" />
      <path d={`M${x + 30} 196L${cx} 124L${x + L - 30} 196`} stroke="#5f1f19" strokeWidth="2" fill="none" />
      <path d={`M${x - 12} 206L${cx} 104L${x + L + 12} 206`} stroke={NEIGE} strokeWidth="14" fill="none" strokeLinejoin="round" strokeLinecap="round" />
      {[0.18, 0.32, 0.7, 0.84].map((t, i) => {
        const gx = x - 12 + t * (L + 24), gy = t < 0.5 ? 206 - t * 2 * 102 : 104 + (t - 0.5) * 2 * 102
        return <path key={i} d={`M${gx - 4} ${gy + 4}l4 ${10 + (i % 2) * 6}l4 -${10 + (i % 2) * 6}z`} fill={NEIGE} />
      })}
      {/* murs */}
      <rect x={x} y="206" width={L} height={SOL - 206} fill={MUR} />
      <rect x={x} y="206" width={L} height="18" fill={MUR_OMBRE} />
      <rect x={x} y={SOL} width={L} height="40" fill={BOIS} />
      {[0, 1, 2, 3].map((i) => <path key={i} d={`M${x + i * 76 + 30} ${SOL}v40`} stroke={BOIS_FONCE} strokeWidth="2" />)}
      {/* enseigne de la pièce */}
      <g className="enseigne">
        <path d={`M${cx - 40} 128v16M${cx + 40} 128v16`} stroke={BOIS_FONCE} strokeWidth="3" />
        <rect x={cx - 92} y="140" width="184" height="54" rx="6" fill={BOIS} stroke={actif ? OR : BOIS_FONCE} strokeWidth={actif ? 4 : 3} />
        <text x={cx} y="162" textAnchor="middle" className="enseigne-titre">{titre}</text>
        <text x={cx} y="186" textAnchor="middle" className="enseigne-n">{n}</text>
      </g>
      {children}
      {/* poteau entre deux pièces */}
      <rect x={x + L - 5} y="206" width="10" height={SOL - 206 + 40} fill={BOIS_FONCE} />
    </g>
  )
}

/* ------------------------------------------------------------------ la scène */
// Sur un écran étroit (« etroit »), la scène est recadrée sur une seule pièce (« vue », de 0 à 4).
export default function Fresque({ parEtape, illisibles, stock, choisie, choisir, etroit = false, vue = 0, lutins = {}, coulisses = null, passages = {} }) {
  const { t, nombre } = useLangue()
  const n = (id) => parEtape[id]?.length || 0
  const [vols, setVols] = useState([])
  const avant = useRef(null)

  // Repère les lettres qui changent de pièce et les fait voyager sur le câble.
  useEffect(() => {
    const maintenant = {}
    for (const [statut, ls] of Object.entries(parEtape)) for (const l of ls) maintenant[l.id] = statut
    if (avant.current) {
      const nouveaux = []
      for (const [id, s] of Object.entries(maintenant)) {
        const de = PIECES.findIndex((p) => p.id === avant.current[id]), vers = PIECES.findIndex((p) => p.id === s)
        if (de >= 0 && vers > de) nouveaux.push({ cle: id + s, de, vers, cadeau: vers >= 3 })
      }
      if (nouveaux.length) {
        setVols((v) => [...v, ...nouveaux.slice(0, 10)].slice(-16))
        setTimeout(() => setVols((v) => v.filter((x) => !nouveaux.some((nn) => nn.cle === x.cle))), 1700)
      }
    }
    avant.current = maintenant
  }, [parEtape])

  // Le traîneau part dès qu'il porte 24 paquets, puis revient vide.
  const CAPACITE = 24
  const [departs, setDeparts] = useState(null)
  const [envol, setEnvol] = useState(false)
  const totalTraineau = n('traineau')
  useEffect(() => {
    if (departs === null) { if (Object.keys(parEtape).length) setDeparts(Math.floor(totalTraineau / CAPACITE)); return }
    if (!envol && totalTraineau - departs * CAPACITE >= CAPACITE) {
      setEnvol(true)
      setTimeout(() => setDeparts((d) => d + 1), 1900)
      setTimeout(() => setEnvol(false), 3300)
    }
  }, [totalTraineau, departs, envol, parEtape])
  const charge = Math.max(0, totalTraineau - (departs || 0) * CAPACITE)

  const enRupture = stock.filter((s) => Number(s.quantite) === 0).length
  return (
    <svg className={'fresque' + (etroit ? ' etroite' : '')} viewBox={etroit ? `${PIECES[vue].x - 24} 92 ${L + 48} 612` : '0 0 1600 760'} role="group" aria-label={t('scene')}>
      {/* ciel de nuit, lune, étoiles */}
      <rect width="1600" height="760" fill={NUIT} />
      <circle cx="1490" cy="70" r="34" fill="#f5ecd0" /><circle cx="1478" cy="62" r="34" fill={NUIT} />
      {[[90, 60], [260, 30], [470, 70], [610, 26], [820, 50], [1040, 22], [1180, 64], [1330, 36], [150, 140], [1560, 150], [720, 120], [990, 110]].map(([x, y], i) => (
        <path key={i} d={`M${x} ${y - 6}l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6z`} fill="#f5ecd0" opacity={i % 3 ? 0.7 : 1} />
      ))}
      {/* neige au sol */}
      <path d="M0 690q200-22 400 0t400 0t400 0t400 0v70H0z" fill={NEIGE} />

      {/* ---------------- 1. bureau de poste */}
      <Piece p={PIECES[0]} n={n('recue')} actif={choisie === 'recue'} choisir={choisir}>
        {/* casiers de tri */}
        <rect x="62" y="262" width="150" height="120" fill={BOIS} />
        {Array.from({ length: 12 }, (_, i) => (
          <g key={i}><rect x={68 + (i % 4) * 36} y={268 + Math.floor(i / 4) * 38} width="32" height="32" fill={BOIS_FONCE} />
            {i < n('recue') && <rect x={72 + (i % 4) * 36} y={282 + Math.floor(i / 4) * 38} width="24" height="16" fill="#fffaf0" />}</g>
        ))}
        {/* sac postal et lettres au sol */}
        <path d="M222 650q-14-70 18-92q26 4 40 0q30 24 16 92z" fill="#b99a6c" />
        <path d="M236 560q16-12 40 0" stroke="#7a6038" strokeWidth="4" fill="none" />
        {Array.from({ length: nb(n('recue'), 14) }, (_, i) => <Enveloppe key={i} x={238 + (i % 4) * 12} y={556 - Math.floor(i / 4) * 9 - (i % 2) * 3} r={(i * 37) % 40 - 20} />)}
        <Lutin x={140} y={SOL} casquette tunique="#24406e" main="lettre" travaille={n('recue') > 0} />
        {/* caisse des lettres illisibles */}
        <g className="illisibles" onClick={(e) => { e.stopPropagation(); choisir('illisible') }}>
          <rect x="52" y="586" width="66" height="64" fill="#7d6a52" stroke={BOIS_FONCE} strokeWidth="3" />
          <path d="M52 606h66M52 628h66" stroke={BOIS_FONCE} strokeWidth="2" />
          {Array.from({ length: nb(illisibles, 6) }, (_, i) => <circle key={i} cx={64 + i * 9} cy={584 - (i % 2) * 6} r="7" fill="#f3efe4" stroke="#bdb3a0" />)}
          <text x="85" y="622" textAnchor="middle" className="caisse-texte">?{illisibles ? ` ${illisibles}` : ''}</text>
        </g>
      </Piece>

      {/* ---------------- 2. salle de lecture */}
      <Piece p={PIECES[1]} n={n('lue')} actif={choisie === 'lue'} choisir={choisir}>
        {/* bibliothèque */}
        <rect x="364" y="262" width="96" height="190" fill={BOIS} />
        {[0, 1, 2].map((r) => <g key={r}><rect x="368" y={300 + r * 60} width="88" height="6" fill={BOIS_FONCE} />
          {Array.from({ length: 7 }, (_, i) => <rect key={i} x={372 + i * 12} y={268 + r * 60 + (i % 3) * 4} width="10" height={32 - (i % 3) * 4} fill={[ROUGE, SAPIN, OR, '#24406e'][(i + r) % 4]} />)}</g>)}
        {/* lampe et fauteuil */}
        <path d="M596 650v-200" stroke="#3a3a3a" strokeWidth="4" />
        <path d="M576 452h40l-10-26h-20z" fill={OR} />
        <path d="M582 452l-70 198h168z" fill="#ffe9a8" opacity={n('lue') ? 0.35 : 0.08} />
        <path d="M470 650v-60q0-30 30-30h70q30 0 30 30v60" fill={ROUGE} />
        <rect x="462" y="586" width="152" height="40" rx="10" fill="#9c1222" />
        <Lutin x={538} y={600} lunettes main="lettre" bonnet="#2f7a50" tunique={ROUGE} travaille={n('lue') > 0} dort={lutins.lecteur} echelle={0.95} />
        {/* lettres lues, sur la petite table */}
        <rect x="380" y="580" width="60" height="8" fill={BOIS_FONCE} /><rect x="406" y="588" width="8" height="62" fill={BOIS_FONCE} />
        {Array.from({ length: nb(n('lue'), 10) }, (_, i) => <rect key={i} x={384 + (i % 3) * 3} y={570 - i * 4} width="44" height="5" fill="#fffaf0" stroke="#c9b8e6" strokeWidth=".8" transform={`rotate(${(i * 23) % 10 - 5} 406 ${570 - i * 4})`} />)}
      </Piece>

      {/* ---------------- 3. l'établi */}
      <Piece p={PIECES[2]} n={n('fabrication')} actif={choisie === 'fabrication'} choisir={choisir} cheminee>
        {/* panneau à outils */}
        <rect x="668" y="250" width="160" height="96" fill="#c89c66" />
        {Array.from({ length: 24 }, (_, i) => <circle key={i} cx={680 + (i % 8) * 20} cy={262 + Math.floor(i / 8) * 26} r="2" fill={BOIS_FONCE} />)}
        <path d="M690 268v50M688 268h6" stroke="#5b6470" strokeWidth="5" /><path d="M728 266l18 46" stroke={BOIS} strokeWidth="6" /><path d="M762 268v42h22" stroke="#5b6470" strokeWidth="5" fill="none" />
        <circle cx="808" cy="290" r="14" fill="none" stroke="#5b6470" strokeWidth="5" />
        {/* réserve de jouets : étagères, une case par jouet, vide en cas de rupture */}
        <g className="reserve-etagere" onClick={(e) => { e.stopPropagation(); choisir('reserve') }}>
          <rect x="846" y="250" width="92" height="206" fill={BOIS_FONCE} />
          {stock.slice(0, 20).map((s, i) => {
            const q = Number(s.quantite), plein = q > 0
            return <rect key={s.id} x={852 + (i % 4) * 21} y={256 + Math.floor(i / 4) * 40} width="17" height={plein ? 10 + Math.min(24, q) : 4}
              transform={`translate(0 ${plein ? 34 - (10 + Math.min(24, q)) : 30})`} fill={plein ? COULEURS_PAQUETS[i % 6] : ROUGE} opacity={plein ? 1 : 0.5} />
          })}
          {enRupture > 0 && (() => {
          const txt = t(enRupture > 1 ? 'rupturesN' : 'ruptures', { n: enRupture }), w = 16 + txt.length * 8.2
          return <g transform="translate(892 470) rotate(-8)"><rect x={-w / 2} y="-14" width={w} height="24" fill={NEIGE} stroke={ROUGE} strokeWidth="2.5" /><text textAnchor="middle" y="4" className="tampon">{txt}</text></g>
        })()}
        </g>
        {/* établi */}
        <rect x="664" y="560" width="200" height="16" fill={BOIS} /><rect x="672" y="576" width="12" height="74" fill={BOIS_FONCE} /><rect x="844" y="576" width="12" height="74" fill={BOIS_FONCE} />
        {Array.from({ length: nb(n('fabrication'), 7) }, (_, i) => <Jouet key={i} x={688 + i * 26} y={560} i={i} />)}
        <Lutin x={760} y={SOL} main="marteau" bonnet={OR} tunique="#2f7a50" travaille={n('fabrication') > 0} sens={-1} />
      </Piece>

      {/* ---------------- 4. emballage */}
      <Piece p={PIECES[3]} n={n('emballee')} actif={choisie === 'emballee'} choisir={choisir}>
        {/* rouleaux de papier au mur */}
        {[0, 1, 2, 3].map((i) => <g key={i}><rect x={976 + i * 34} y="262" width="22" height="120" rx="4" fill={COULEURS_PAQUETS[i]} />
          {[0, 1, 2, 3, 4, 5].map((j) => <circle key={j} cx={987 + i * 34} cy={276 + j * 20} r="3" fill={NEIGE} opacity=".6" />)}</g>)}
        <circle cx="1150" cy="300" r="26" fill="none" stroke={ROUGE} strokeWidth="10" /><circle cx="1150" cy="300" r="8" fill={BOIS} />
        {/* table d'emballage */}
        <rect x="980" y="556" width="150" height="14" fill={BOIS} /><rect x="988" y="570" width="10" height="80" fill={BOIS_FONCE} /><rect x="1112" y="570" width="10" height="80" fill={BOIS_FONCE} />
        <Lutin x={1046} y={SOL} main="ruban" bonnet="#24406e" tunique={ROUGE} travaille={n('emballee') > 0} />
        {Array.from({ length: nb(n('emballee'), 12) }, (_, i) => <Paquet key={i} x={1170 + (i % 3) * 34} y={SOL - Math.floor(i / 3) * 26} i={i} />)}
      </Piece>

      {/* ---------------- 5. garage du traîneau */}
      <Piece p={PIECES[4]} n={n('traineau')} actif={choisie === 'traineau'} choisir={choisir}>
        {/* grande porte ouverte sur la nuit */}
        <path d="M1300 650V330q0-60 110-60t110 60v320z" fill={NUIT} />
        <path d="M1300 650V330q0-60 110-60t110 60v320" fill="none" stroke={BOIS_FONCE} strokeWidth="8" />
        <path d="M1310 650q100-20 200 0" fill={NEIGE} />
        {[[1350, 320], [1440, 300], [1480, 360], [1380, 380]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2" fill="#f5ecd0" />)}
        <g className={'attelage' + (envol ? ' envol' : '')}>
        {/* renne */}
        <g transform="translate(1494 600)">
          <rect x="-34" y="-30" width="58" height="26" rx="12" fill="#8a5a35" />
          {[-28, -14, 8, 18].map((lx) => <rect key={lx} x={lx} y="-8" width="6" height="58" fill="#6e4628" />)}
          <path d="M18 -26l14-30h16l-6 26z" fill="#8a5a35" /><circle cx="46" cy="-56" r="10" fill="#8a5a35" />
          <circle cx="56" cy="-54" r="4.5" fill={ROUGE} /><circle cx="44" cy="-60" r="1.8" fill="#2b1d12" />
          <path d="M40 -64l-6-18l-8 6M34 -82l2-8M44 -64l4-20l8 4M48 -84l-2-8" stroke="#5e3b22" strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>
        {/* traîneau et sa charge */}
        <g transform="translate(1316 650)">
          <path d="M0 -8h170q24 0 24-24" stroke={OR} strokeWidth="5" fill="none" />
          <path d="M14 -8v-14M150 -8v-14" stroke={OR} strokeWidth="5" />
          <path d="M0 -22h168q16 0 18-40l-12 2q-4 18-16 18H18q-14 0-18-20z" fill={ROUGE} />
          {Array.from({ length: nb(charge, 24) }, (_, i) => <Paquet key={i} x={30 + (i % 6) * 22} y={-58 - Math.floor(i / 6) * 18} w={22} h={18} i={i + 2} />)}
          {charge > 24 && <text x="90" y={-148} textAnchor="middle" className="surplus">{t('etPlus', { n: charge - 24 })}</text>}
        </g>
        </g>
        {departs > 0 && <text x="1408" y="676" textAnchor="middle" className="departs">{t('departs', { n: departs })}</text>}
        <Lutin x={1288} y={SOL} main="liste" bonnet={ROUGE} tunique={SAPIN} travaille={n('traineau') > 0} dort={lutins.traineau} echelle={0.85} />
      </Piece>


      {/* câble de transport entre les pièces */}
      <path d={`M40 ${CABLE}H1560`} stroke="#3a2a1c" strokeWidth="3" />
      {PIECES.map((p) => <circle key={p.id} cx={p.x + L / 2} cy={CABLE} r="7" fill="#3a2a1c" />)}
      {vols.map((v, i) => (
        <g key={v.cle} className="vol" style={{ '--dx': `${(v.vers - v.de) * L}px`, animationDelay: `${(i % 5) * 0.12}s` }}>
          <g transform={`translate(${PIECES[v.de].x + L / 2} ${CABLE})`}>
            <path d="M0 0v12" stroke="#3a2a1c" strokeWidth="2" />
            {v.cadeau ? <Paquet x={0} y={36} w={24} h={22} i={i} /> : <Enveloppe x={0} y={22} />}
          </g>
        </g>
      ))}
      {coulisses && PIECES.map((p) => <Coulisse key={p.id} p={p} lignes={lignesCoulisses(p.id, coulisses, { t, nombre, n, lutins, enRupture, illisibles, passages })} />)}
    </svg>
  )
}
