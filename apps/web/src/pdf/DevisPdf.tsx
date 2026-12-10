import {
  type Cabinet,
  calculerTotaux,
  dateValidite,
  type Devis,
  formaterDate,
  formaterMontant,
  formaterNombre,
  phraseArrete,
  type Template,
} from "@dental-quote/core";
import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Styles } from "@react-pdf/renderer";

type Style = Styles[string];

export type DonneesPdf = { devis: Devis; cabinet: Cabinet; template: Template };

const ENCRE = "#0f172a";
const GRIS = "#64748b";
const FILET = "#e2e8f0";
const B = "Helvetica-Bold";

/** Mélange une couleur hexadécimale avec du blanc (t = 0 : inchangée, 1 : blanc). */
function eclaircir(hex: string, t: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const canal = (decalage: number) => {
    const c = (n >> decalage) & 255;
    return Math.round(c + (255 - c) * t)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${canal(16)}${canal(8)}${canal(0)}`;
}

/* ------------------------------------------------------------------ */
/* Données communes à toutes les mises en page                        */
/* ------------------------------------------------------------------ */

function preparer({ devis, cabinet, template }: DonneesPdf) {
  const totaux = calculerTotaux(devis);
  const dateRef = devis.finaliseLe ?? devis.creeLe;
  const praticien = cabinet.praticiens.find((p) => p.id === devis.praticienId);
  const p = devis.patient;
  return {
    devis,
    cabinet,
    template,
    totaux,
    montants: new Map(totaux.lignes.map((l) => [l.id, l.montant])),
    couleur: template.couleur,
    numero: devis.numero ?? "BROUILLON",
    date: formaterDate(dateRef),
    validite: formaterDate(dateValidite(dateRef, devis.validiteJours)),
    praticien: praticien ? [praticien.titre, praticien.nom].filter(Boolean).join(" ") : undefined,
    // La signature n'engage que sur un devis finalisé (numéroté) : jamais sur un brouillon diffusable.
    signature: devis.statut === "finalise" ? praticien?.signature : undefined,
    cachet: devis.statut === "finalise" ? cabinet.cachet : undefined,
    /** Brouillon : ce qui sera apposé à la finalisation (rien n'est imprimé avant). */
    aLaFinalisation:
      devis.statut === "finalise"
        ? undefined
        : praticien?.signature && cabinet.cachet
          ? "Signature et cachet apposés à la finalisation"
          : praticien?.signature
            ? "Signature apposée à la finalisation"
            : cabinet.cachet
              ? "Cachet apposé à la finalisation"
              : undefined,
    patient: p.nom || "—",
    detailsPatient: [p.telephone, p.age !== undefined && `${p.age} ans`].filter(Boolean).join("  ·  "),
    coordonnees: [cabinet.adresse, cabinet.telephones.join(" / "), cabinet.email].filter(Boolean) as string[],
    legal: [cabinet.ifu && `IFU : ${cabinet.ifu}`, cabinet.rccm && `RCCM : ${cabinet.rccm}`]
      .filter(Boolean)
      .join("  ·  "),
    libelleRemise: `Remise${devis.remise?.type === "pourcentage" ? ` (${devis.remise.valeur} %)` : ""}`,
    assurance: template.sections.assurance ? devis.assurance : undefined,
    lettres: template.sections.montantEnLettres && totaux.total > 0 ? phraseArrete(totaux.total) : undefined,
    conditions:
      template.sections.conditionsPaiement && (cabinet.modesPaiement.length > 0 || cabinet.conditionsDefaut)
        ? [
            cabinet.modesPaiement.length > 0
              ? `Modes de paiement acceptés : ${cabinet.modesPaiement.join(", ")}.`
              : undefined,
            cabinet.conditionsDefaut,
          ].filter(Boolean)
        : undefined,
  };
}
type Ctx = ReturnType<typeof preparer>;

/* ------------------------------------------------------------------ */
/* Blocs réutilisables                                                */
/* ------------------------------------------------------------------ */

type StylesTableau = {
  entete: Style;
  texteEntete: Style;
  ligne: (index: number) => Style;
  cellule?: Style;
  numeros?: boolean;
};

const COLONNES = {
  numero: { width: "6%" },
  dents: { width: "13%" },
  designation: { flex: 1, paddingRight: 6 },
  quantite: { width: "7%", textAlign: "right" },
  prix: { width: "17%", textAlign: "right" },
  montant: { width: "17%", textAlign: "right" },
} satisfies Record<string, Style>;

function Tableau({ c, s }: { c: Ctx; s: StylesTableau }) {
  const cel = (col: Style, extra?: Style) => [col, s.cellule ?? {}, extra ?? {}];
  return (
    <View>
      <View style={[{ flexDirection: "row" }, s.entete]} fixed>
        {s.numeros ? <Text style={cel(COLONNES.numero, s.texteEntete)}>N°</Text> : null}
        <Text style={cel(COLONNES.dents, s.texteEntete)}>Dent(s)</Text>
        <Text style={cel(COLONNES.designation, s.texteEntete)}>Désignation</Text>
        <Text style={cel(COLONNES.quantite, s.texteEntete)}>Qté</Text>
        <Text style={cel(COLONNES.prix, s.texteEntete)}>P.U. (FCFA)</Text>
        <Text style={cel(COLONNES.montant, s.texteEntete)}>Montant</Text>
      </View>
      {c.devis.lignes.length === 0 ? (
        <View style={[{ flexDirection: "row" }, s.ligne(0)]}>
          <Text style={[{ width: "100%", textAlign: "center", color: GRIS }, s.cellule ?? {}]}>Aucun acte</Text>
        </View>
      ) : (
        c.devis.lignes.map((l, i) => (
          <View key={l.id} style={[{ flexDirection: "row" }, s.ligne(i)]} wrap={false}>
            {s.numeros ? <Text style={cel(COLONNES.numero, { color: GRIS })}>{i + 1}</Text> : null}
            <Text style={cel(COLONNES.dents)}>{l.dents.join(", ") || "—"}</Text>
            <Text style={cel(COLONNES.designation)}>{l.designation || "—"}</Text>
            <Text style={cel(COLONNES.quantite)}>{l.quantite}</Text>
            <Text style={cel(COLONNES.prix)}>{formaterNombre(l.prixUnitaire)}</Text>
            <Text style={cel(COLONNES.montant)}>{formaterNombre(c.montants.get(l.id) ?? 0)}</Text>
          </View>
        ))
      )}
    </View>
  );
}

type StylesTotaux = { conteneur: Style; ligne: Style; total: Style; texteTotal: Style; reste?: Style; texteReste?: Style };

function LigneTotal({ libelle, valeur, style }: { libelle: string; valeur: string; style: Style }) {
  return (
    <View style={[{ flexDirection: "row", justifyContent: "space-between" }, style]}>
      <Text>{libelle}</Text>
      <Text>{valeur}</Text>
    </View>
  );
}

function Totaux({ c, s }: { c: Ctx; s: StylesTotaux }) {
  const { totaux } = c;
  return (
    <View style={s.conteneur} wrap={false}>
      {totaux.remise > 0 ? (
        <>
          <LigneTotal style={s.ligne} libelle="Sous-total" valeur={formaterMontant(totaux.sousTotal)} />
          <LigneTotal style={s.ligne} libelle={c.libelleRemise} valeur={`– ${formaterMontant(totaux.remise)}`} />
        </>
      ) : null}
      <View style={[{ flexDirection: "row", justifyContent: "space-between" }, s.total]}>
        <Text style={s.texteTotal}>Total</Text>
        <Text style={s.texteTotal}>{formaterMontant(totaux.total)}</Text>
      </View>
      {c.assurance ? (
        <>
          <LigneTotal
            style={s.ligne}
            libelle={`Part ${c.assurance.nom.trim() || "assurance"} (${c.assurance.taux} %)`}
            valeur={`– ${formaterMontant(totaux.partAssurance)}`}
          />
          <View style={[{ flexDirection: "row", justifyContent: "space-between" }, s.reste ?? s.ligne]}>
            <Text style={s.texteReste ?? { fontFamily: B }}>Reste à charge</Text>
            <Text style={s.texteReste ?? { fontFamily: B }}>{formaterMontant(totaux.resteACharge)}</Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

function Annexes({ c, etiquette, marge }: { c: Ctx; etiquette: Style; marge: number }) {
  return (
    <>
      {c.conditions ? (
        <View style={{ marginTop: marge }} wrap={false}>
          <Text style={etiquette}>Conditions de paiement</Text>
          {c.conditions.map((t) => (
            <Text key={t}>{t}</Text>
          ))}
        </View>
      ) : null}
      {c.devis.notes ? (
        <View style={{ marginTop: marge }} wrap={false}>
          <Text style={etiquette}>Notes</Text>
          <Text>{c.devis.notes}</Text>
        </View>
      ) : null}
    </>
  );
}

function Signature({ c, style }: { c: Ctx; style?: Style }) {
  if (!c.template.sections.signature) return null;
  return (
    <View style={[{ marginTop: 28, marginLeft: "auto", width: "40%", alignItems: "center" }, style ?? {}]} wrap={false}>
      <Text style={{ color: GRIS }}>{c.praticien ?? "Le praticien"}</Text>
      <View
        style={{ height: 48, width: "100%", borderBottomWidth: 0.5, borderBottomColor: GRIS, marginTop: 6, alignItems: "center", justifyContent: "flex-end" }}
      >
        {/* Cachet légèrement incliné, à cheval sur la zone de signature, comme un tampon réel. */}
        {c.cachet ? (
          <Image src={c.cachet} style={{ position: "absolute", left: 0, bottom: -12, width: 64, height: 64, objectFit: "contain", transform: "rotate(-8deg)", opacity: 0.9 }} />
        ) : null}
        {c.signature ? (
          <Image src={c.signature} style={{ height: 44, width: "100%", objectFit: "contain", marginBottom: 2 }} />
        ) : c.aLaFinalisation ? (
          <Text style={{ fontSize: 7, color: GRIS, marginBottom: 4 }}>{c.aLaFinalisation}</Text>
        ) : null}
      </View>
    </View>
  );
}

function PiedDePage({ c, style }: { c: Ctx; style?: Style }) {
  if (!c.template.piedDePage) return null;
  return (
    <Text
      style={[{ position: "absolute", bottom: 22, left: 40, right: 40, textAlign: "center", fontSize: 7.5, color: GRIS }, style ?? {}]}
      fixed
    >
      {c.template.piedDePage}
    </Text>
  );
}

/** Logo + identité du cabinet, alignés selon le réglage du modèle. */
function Identite({ c, nom, texte, logo }: { c: Ctx; nom: Style; texte: Style; logo: number }) {
  const pos = c.template.positionLogo;
  return (
    <View
      style={{
        flexDirection: pos === "centre" ? "column" : pos === "droite" ? "row-reverse" : "row",
        alignItems: pos === "centre" ? "center" : "flex-start",
        gap: pos === "centre" ? 6 : 14,
      }}
    >
      {c.cabinet.logo ? <Image src={c.cabinet.logo} style={{ width: logo, height: logo, objectFit: "contain" }} /> : null}
      <View style={{ alignItems: pos === "centre" ? "center" : pos === "droite" ? "flex-end" : "flex-start" }}>
        <Text style={nom}>{c.cabinet.nom}</Text>
        {c.coordonnees.map((t) => (
          <Text key={t} style={texte}>
            {t}
          </Text>
        ))}
        {c.legal ? <Text style={texte}>{c.legal}</Text> : null}
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */
/* 1. Classique                                                       */
/* ------------------------------------------------------------------ */

const cl = StyleSheet.create({
  page: { padding: 40, paddingBottom: 56, fontSize: 9.5, fontFamily: "Helvetica", color: ENCRE, lineHeight: 1.35 },
  etiquette: { fontSize: 7.5, color: GRIS, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 2 },
});

function Classique({ c }: { c: Ctx }) {
  return (
    <Page size="A4" style={cl.page}>
      <View style={{ marginBottom: 22 }}>
        <Identite c={c} logo={60} nom={{ fontSize: 14, lineHeight: 1.15, fontFamily: B, color: c.couleur, marginBottom: 2 }} texte={{ color: GRIS }} />
      </View>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "flex-end",
          borderBottomWidth: 2,
          borderBottomColor: c.couleur,
          paddingBottom: 8,
          marginBottom: 16,
        }}
      >
        <Text style={{ fontSize: 20, lineHeight: 1.15, fontFamily: B, letterSpacing: 1, color: c.couleur }}>DEVIS</Text>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ fontFamily: B }}>{c.numero}</Text>
          <Text>Date : {c.date}</Text>
          <Text>Valable jusqu'au : {c.validite}</Text>
        </View>
      </View>
      <View style={{ padding: 10, borderRadius: 4, backgroundColor: "#f8fafc", marginBottom: 16 }}>
        <Text style={cl.etiquette}>Patient</Text>
        <Text style={{ fontFamily: B }}>{c.patient}</Text>
        {c.detailsPatient ? <Text style={{ color: GRIS }}>{c.detailsPatient}</Text> : null}
        {c.praticien ? <Text style={{ color: GRIS, marginTop: 4 }}>Praticien : {c.praticien}</Text> : null}
      </View>
      <Tableau
        c={c}
        s={{
          entete: { paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: c.couleur },
          texteEntete: { fontFamily: B },
          ligne: () => ({ paddingVertical: 6, borderBottomWidth: 0.5, borderBottomColor: FILET }),
        }}
      />
      <Totaux
        c={c}
        s={{
          conteneur: { marginTop: 12, marginLeft: "auto", width: "48%" },
          ligne: { paddingVertical: 3 },
          total: { paddingVertical: 6, marginTop: 4, borderTopWidth: 1, borderTopColor: c.couleur },
          texteTotal: { fontFamily: B },
        }}
      />
      {c.lettres ? <Text style={{ marginTop: 16, fontFamily: "Helvetica-Oblique" }}>{c.lettres}</Text> : null}
      <Annexes c={c} etiquette={cl.etiquette} marge={14} />
      <Signature c={c} />
      <PiedDePage c={c} />
    </Page>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Moderne                                                         */
/* ------------------------------------------------------------------ */

const mo = StyleSheet.create({
  page: { paddingBottom: 56, fontSize: 9.5, fontFamily: "Helvetica", color: ENCRE, lineHeight: 1.35 },
  corps: { paddingHorizontal: 40 },
  etiquette: { fontSize: 7.5, fontFamily: B, textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 4 },
  carte: { flex: 1, padding: 12, borderRadius: 6 },
});

function Moderne({ c }: { c: Ctx }) {
  const teinte = eclaircir(c.couleur, 0.9);
  const zebre = eclaircir(c.couleur, 0.95);
  const pos = c.template.positionLogo;
  return (
    <Page size="A4" style={mo.page}>
      <View
        style={{
          backgroundColor: c.couleur,
          color: "#ffffff",
          paddingHorizontal: 40,
          paddingVertical: 28,
          flexDirection: pos === "centre" ? "column" : pos === "droite" ? "row-reverse" : "row",
          justifyContent: "space-between",
          alignItems: pos === "centre" ? "center" : "flex-start",
          gap: 16,
        }}
      >
        <View style={{ flexDirection: pos === "droite" ? "row-reverse" : "row", gap: 12, alignItems: "center", maxWidth: "65%" }}>
          {c.cabinet.logo ? (
            <View style={{ backgroundColor: "#ffffff", borderRadius: 6, padding: 4 }}>
              <Image src={c.cabinet.logo} style={{ width: 48, height: 48, objectFit: "contain" }} />
            </View>
          ) : null}
          <View style={{ alignItems: pos === "droite" ? "flex-end" : pos === "centre" ? "center" : "flex-start" }}>
            <Text style={{ fontSize: 15, lineHeight: 1.15, fontFamily: B, marginBottom: 3 }}>{c.cabinet.nom}</Text>
            {c.coordonnees.map((t) => (
              <Text key={t} style={{ opacity: 0.85, fontSize: 8.5 }}>
                {t}
              </Text>
            ))}
            {c.legal ? <Text style={{ opacity: 0.85, fontSize: 8.5 }}>{c.legal}</Text> : null}
          </View>
        </View>
        <View style={{ alignItems: pos === "droite" ? "flex-start" : pos === "centre" ? "center" : "flex-end" }}>
          <Text style={{ fontSize: 26, lineHeight: 1.15, fontFamily: B, letterSpacing: 2 }}>DEVIS</Text>
          <Text style={{ opacity: 0.9 }}>{c.numero}</Text>
        </View>
      </View>

      <View style={[mo.corps, { flexDirection: "row", gap: 12, marginTop: 22, marginBottom: 18 }]}>
        <View style={[mo.carte, { backgroundColor: teinte }]}>
          <Text style={[mo.etiquette, { color: c.couleur }]}>Patient</Text>
          <Text style={{ fontFamily: B, fontSize: 11, lineHeight: 1.15 }}>{c.patient}</Text>
          {c.detailsPatient ? <Text style={{ color: GRIS }}>{c.detailsPatient}</Text> : null}
        </View>
        <View style={[mo.carte, { backgroundColor: teinte }]}>
          <Text style={[mo.etiquette, { color: c.couleur }]}>Détails</Text>
          <Text>Date : {c.date}</Text>
          <Text>Valable jusqu'au : {c.validite}</Text>
          {c.praticien ? <Text>Praticien : {c.praticien}</Text> : null}
        </View>
      </View>

      <View style={mo.corps}>
        <Tableau
          c={c}
          s={{
            entete: { backgroundColor: c.couleur, borderRadius: 4, paddingVertical: 7, paddingHorizontal: 8 },
            texteEntete: { fontFamily: B, color: "#ffffff" },
            ligne: (i) => ({ paddingVertical: 7, paddingHorizontal: 8, backgroundColor: i % 2 ? zebre : "#ffffff" }),
          }}
        />
        <Totaux
          c={c}
          s={{
            conteneur: { marginTop: 14, marginLeft: "auto", width: "50%" },
            ligne: { paddingVertical: 3, paddingHorizontal: 8 },
            total: { backgroundColor: c.couleur, borderRadius: 4, paddingVertical: 8, paddingHorizontal: 8, marginVertical: 4 },
            texteTotal: { fontFamily: B, color: "#ffffff", fontSize: 12, lineHeight: 1.15 },
            reste: { backgroundColor: teinte, borderRadius: 4, paddingVertical: 6, paddingHorizontal: 8, marginTop: 4 },
            texteReste: { fontFamily: B, color: c.couleur },
          }}
        />
        {c.lettres ? (
          <View style={{ marginTop: 16, borderLeftWidth: 3, borderLeftColor: c.couleur, paddingLeft: 10 }}>
            <Text style={{ fontFamily: "Helvetica-Oblique" }}>{c.lettres}</Text>
          </View>
        ) : null}
        <Annexes c={c} etiquette={{ ...mo.etiquette, color: c.couleur }} marge={14} />
        <Signature c={c} />
      </View>
      <View style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 6, backgroundColor: c.couleur }} fixed />
      <PiedDePage c={c} />
    </Page>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Épurée                                                          */
/* ------------------------------------------------------------------ */

const ep = StyleSheet.create({
  page: { padding: 56, paddingBottom: 64, fontSize: 9.5, fontFamily: "Helvetica", color: "#1e293b", lineHeight: 1.5 },
  etiquette: { fontSize: 7, color: GRIS, textTransform: "uppercase", letterSpacing: 1.4, marginBottom: 3 },
});

function Info({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={ep.etiquette}>{libelle}</Text>
      <Text>{valeur}</Text>
    </View>
  );
}

function Epuree({ c }: { c: Ctx }) {
  return (
    <Page size="A4" style={ep.page}>
      <Identite c={c} logo={44} nom={{ fontSize: 11, lineHeight: 1.15, fontFamily: B, marginBottom: 2 }} texte={{ color: GRIS, fontSize: 8 }} />

      <Text style={{ fontSize: 32, lineHeight: 1.15, marginTop: 40, letterSpacing: -0.5 }}>Devis</Text>
      <View style={{ width: 28, height: 2, backgroundColor: c.couleur, marginTop: 6, marginBottom: 24 }} />

      <View style={{ flexDirection: "row", gap: 16, marginBottom: 28 }}>
        <View style={{ flex: 1.6 }}>
          <Text style={ep.etiquette}>Patient</Text>
          <Text style={{ fontFamily: B }}>{c.patient}</Text>
          {c.detailsPatient ? <Text style={{ color: GRIS }}>{c.detailsPatient}</Text> : null}
        </View>
        <Info libelle="Numéro" valeur={c.numero} />
        <Info libelle="Date" valeur={c.date} />
        <Info libelle="Valable jusqu'au" valeur={c.validite} />
      </View>

      <Tableau
        c={c}
        s={{
          entete: { paddingBottom: 6, borderBottomWidth: 0.75, borderBottomColor: "#1e293b" },
          texteEntete: { fontSize: 7, color: GRIS, textTransform: "uppercase", letterSpacing: 1.2 },
          ligne: () => ({ paddingVertical: 9, borderBottomWidth: 0.5, borderBottomColor: "#eef2f6" }),
        }}
      />
      <Totaux
        c={c}
        s={{
          conteneur: { marginTop: 18, marginLeft: "auto", width: "44%" },
          ligne: { paddingVertical: 3, color: GRIS },
          total: { paddingVertical: 8, marginTop: 6, borderTopWidth: 0.75, borderTopColor: "#1e293b" },
          texteTotal: { fontSize: 14, lineHeight: 1.15, color: c.couleur },
          texteReste: { fontFamily: B, color: "#1e293b" },
        }}
      />
      {c.lettres ? <Text style={{ marginTop: 22, color: GRIS, fontFamily: "Helvetica-Oblique" }}>{c.lettres}</Text> : null}
      <Annexes c={c} etiquette={ep.etiquette} marge={18} />
      {c.praticien ? <Text style={{ marginTop: 18, color: GRIS }}>Praticien : {c.praticien}</Text> : null}
      <Signature c={c} style={{ marginTop: 36 }} />
      <PiedDePage c={c} style={{ bottom: 28, left: 56, right: 56 }} />
    </Page>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Compacte                                                        */
/* ------------------------------------------------------------------ */

const GRILLE = "#94a3b8";
const co = StyleSheet.create({
  page: { padding: 28, paddingBottom: 44, fontSize: 8.5, fontFamily: "Helvetica", color: ENCRE, lineHeight: 1.25 },
  etiquette: { fontSize: 7, fontFamily: B, textTransform: "uppercase", marginBottom: 1 },
  cadre: { borderWidth: 0.75, borderColor: GRILLE },
});

function Compacte({ c }: { c: Ctx }) {
  const teinte = eclaircir(c.couleur, 0.85);
  const pos = c.template.positionLogo;
  const champs = [
    ["Patient", c.patient],
    ...(c.devis.patient.telephone ? [["Tél.", c.devis.patient.telephone]] : []),
    ...(c.devis.patient.age !== undefined ? [["Âge", `${c.devis.patient.age} ans`]] : []),
    ...(c.praticien ? [["Praticien", c.praticien]] : []),
  ];
  return (
    <Page size="A4" style={co.page}>
      <View
        style={{
          flexDirection: pos === "droite" ? "row-reverse" : "row",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: 12,
          marginBottom: 10,
        }}
      >
        <View style={{ flexDirection: pos === "droite" ? "row-reverse" : "row", gap: 8, flex: 1, alignItems: "flex-start" }}>
          {c.cabinet.logo ? <Image src={c.cabinet.logo} style={{ width: 38, height: 38, objectFit: "contain" }} /> : null}
          <View style={{ flex: 1, alignItems: pos === "droite" ? "flex-end" : "flex-start" }}>
            <Text style={{ fontSize: 11, lineHeight: 1.15, fontFamily: B, color: c.couleur }}>{c.cabinet.nom}</Text>
            {c.coordonnees.length > 0 ? <Text style={{ color: GRIS }}>{c.coordonnees.join("  ·  ")}</Text> : null}
            {c.legal ? <Text style={{ color: GRIS }}>{c.legal}</Text> : null}
          </View>
        </View>
        <View style={[co.cadre, { borderColor: c.couleur, minWidth: 150 }]}>
          <Text style={{ backgroundColor: c.couleur, color: "#ffffff", fontFamily: B, paddingVertical: 3, paddingHorizontal: 6 }}>
            DEVIS N° {c.numero}
          </Text>
          <View style={{ paddingVertical: 3, paddingHorizontal: 6 }}>
            <Text>Date : {c.date}</Text>
            <Text>Valable jusqu'au : {c.validite}</Text>
          </View>
        </View>
      </View>

      <View style={[co.cadre, { flexDirection: "row", flexWrap: "wrap", gap: 14, paddingVertical: 4, paddingHorizontal: 6, marginBottom: 8 }]}>
        {champs.map(([k, v]) => (
          <Text key={k}>
            <Text style={{ fontFamily: B }}>{k} : </Text>
            {v}
          </Text>
        ))}
      </View>

      <View style={{ borderTopWidth: 0.75, borderLeftWidth: 0.75, borderColor: GRILLE }}>
        <Tableau
          c={c}
          s={{
            numeros: true,
            entete: { backgroundColor: teinte },
            texteEntete: { fontFamily: B },
            ligne: () => ({}),
            cellule: {
              paddingVertical: 3,
              paddingHorizontal: 4,
              borderRightWidth: 0.75,
              borderBottomWidth: 0.75,
              borderColor: GRILLE,
            },
          }}
        />
      </View>

      <View style={{ flexDirection: "row", gap: 10, marginTop: 8 }} wrap={false}>
        <View style={{ flex: 1 }}>
          {c.lettres ? (
            <View style={[co.cadre, { padding: 5, marginBottom: 6 }]}>
              <Text style={co.etiquette}>Arrêté</Text>
              <Text>{c.lettres}</Text>
            </View>
          ) : null}
          <Annexes c={c} etiquette={co.etiquette} marge={4} />
        </View>
        <View style={{ width: "42%" }}>
          <Totaux
            c={c}
            s={{
              conteneur: co.cadre,
              ligne: { paddingVertical: 2.5, paddingHorizontal: 6, borderBottomWidth: 0.75, borderBottomColor: GRILLE },
              total: { paddingVertical: 4, paddingHorizontal: 6, backgroundColor: teinte, borderBottomWidth: 0.75, borderBottomColor: GRILLE },
              texteTotal: { fontFamily: B, fontSize: 10, lineHeight: 1.15 },
            }}
          />
          <Signature c={c} style={{ marginTop: 10, width: "100%" }} />
        </View>
      </View>
      <PiedDePage c={c} style={{ bottom: 16, left: 28, right: 28 }} />
    </Page>
  );
}

/* ------------------------------------------------------------------ */

const MISES_EN_PAGE = { classique: Classique, moderne: Moderne, epuree: Epuree, compacte: Compacte };

export function DevisPdf(donnees: DonneesPdf) {
  const c = preparer(donnees);
  const MiseEnPage = MISES_EN_PAGE[donnees.template.disposition] ?? Classique;
  return (
    <Document title={donnees.devis.numero ? `Devis ${donnees.devis.numero}` : "Devis (brouillon)"} language="fr">
      <MiseEnPage c={c} />
    </Document>
  );
}
