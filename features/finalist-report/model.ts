/**
 * Finalist report numbers, shared by the on-screen Report tab, the Excel
 * workbook and the PDF print view so all three always agree.
 */
import type { StudentListItem } from "@/services/studentService";
import { MAX_ELIGIBLE_AGE, MIN_ELIGIBLE_AGE, POOR_LEVELS } from "@/lib/constants";
import { getAge, getLatestVisit, getMajor, getPovertyCertificateStatus, isAgeOutOfRange } from "@/features/social-form/derived";

export type FinalistView = "selected" | "waitlisted" | "all";

export const VIEW_LABELS: Record<FinalistView, string> = {
  selected: "Main List",
  waitlisted: "Waiting List",
  all: "All finalists",
};

/** Gender is the only identity colour; the palette is CVD-safe with >= 3:1 contrast on white. */
export const GENDERS = [
  { key: "female", label: "Female", color: "#db2777" },
  { key: "male", label: "Male", color: "#2563eb" },
  { key: "lgbtqia+", label: "LGBTQIA+", color: "#d97706" },
] as const;

/** Passerelles Numériques brand colours (same as the Annual Report's Classic template). */
export const BRAND = {
  navy: "#00427A",
  orange: "#F28C28",
  cyan: "#1BA1E2",
  ink: "#1E293B",
  muted: "#64748B",
  line: "#E2E8F0",
  soft: "#F1F7FC",
  mutedBar: "#CBD5E1",
  warning: "#B45309",
};

const nf = new Intl.NumberFormat("en-US");
export const fmt = (n: number) => nf.format(n);
export const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);
/** Percentage text; a non-zero share that rounds to 0 reads "<1%" rather than a misleading "0%". */
export const pctText = (part: number, total: number) => (part > 0 && pct(part, total) === 0 ? "<1%" : `${pct(part, total)}%`);

export type BarRow = { label: string; value: number; note?: string; muted?: boolean };

/** Keeps the biggest rows and folds the rest into "Others" so the list stays readable. */
export function topRows(counts: Map<string, number>, limit: number): BarRow[] {
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const rows: BarRow[] = sorted.slice(0, limit).map(([label, value]) => ({ label, value }));
  const rest = sorted.slice(limit);
  if (rest.length > 0) {
    rows.push({ label: `Others (${rest.length})`, value: rest.reduce((sum, [, v]) => sum + v, 0), muted: true });
  }
  return rows;
}

export function listFor(view: FinalistView, selected: StudentListItem[], waitlisted: StudentListItem[]) {
  return view === "selected" ? selected : view === "waitlisted" ? waitlisted : [...selected, ...waitlisted];
}

export type Analysis = ReturnType<typeof analyse>;

export function analyse(data: StudentListItem[]) {
  const total = data.length;
  const gender: Record<string, number> = { female: 0, male: 0, "lgbtqia+": 0 };
  const genderNgo = {
    ngo: { female: 0, male: 0, "lgbtqia+": 0 } as Record<string, number>,
    none: { female: 0, male: 0, "lgbtqia+": 0 } as Record<string, number>,
  };
  const poor: Record<string, number> = Object.fromEntries(POOR_LEVELS.map((l) => [l, 0]));
  let poorNotSet = 0;
  const major = { science: 0, social_science: 0, none: 0 };
  const cert = { yes: 0, no: 0, none: 0 };
  const ngos = new Map<string, number>();
  let noNgo = 0;
  const provinces = new Map<string, number>();
  const ages = { under: 0, a: 0, b: 0, c: 0, over: 0, unknown: 0 };

  for (const s of data) {
    gender[s.gender] = (gender[s.gender] ?? 0) + 1;
    const ngoName = s.ngo_partners?.organization_name;
    const bucket = ngoName ? genderNgo.ngo : genderNgo.none;
    bucket[s.gender] = (bucket[s.gender] ?? 0) + 1;
    if (ngoName) ngos.set(ngoName, (ngos.get(ngoName) ?? 0) + 1);
    else noNgo += 1;

    const level = s.committee_decisions?.poor_level;
    if (level && level in poor) poor[level] += 1;
    else poorNotSet += 1;

    const m = getLatestVisit(s)?.major;
    if (m === "science") major.science += 1;
    else if (m === "social_science") major.social_science += 1;
    else major.none += 1;

    cert[getPovertyCertificateStatus(s)] += 1;

    const province = s.provinces?.name_en ?? "No province";
    provinces.set(province, (provinces.get(province) ?? 0) + 1);

    const age = getAge(s);
    if (age == null) ages.unknown += 1;
    else if (age < MIN_ELIGIBLE_AGE) ages.under += 1;
    else if (age <= 19) ages.a += 1;
    else if (age <= 22) ages.b += 1;
    else if (age <= MAX_ELIGIBLE_AGE) ages.c += 1;
    else ages.over += 1;
  }

  const outOfRange = data.filter((s) => isAgeOutOfRange(getAge(s))).length;
  return { total, gender, genderNgo, poor, poorNotSet, major, cert, ngos, noNgo, provinces, ages, outOfRange };
}

export type Kpi = { label: string; value: string; detail: string; warning?: boolean };

export function kpis(r: Analysis, viewLabel: string): Kpi[] {
  const withNgo = r.total - r.noNgo;
  const certRecorded = r.cert.yes + r.cert.no;
  return [
    { label: "Students", value: fmt(r.total), detail: viewLabel },
    { label: "Female", value: `${pct(r.gender.female, r.total)}%`, detail: `${fmt(r.gender.female)} of ${fmt(r.total)}` },
    { label: "Referred by an NGO", value: `${pct(withNgo, r.total)}%`, detail: `${fmt(withNgo)} students` },
    { label: "Science track", value: `${pct(r.major.science, r.total)}%`, detail: `${fmt(r.major.science)} students` },
    {
      label: "Poverty certificate",
      value: fmt(r.cert.yes),
      detail: certRecorded > 0 ? `${pct(r.cert.yes, certRecorded)}% of those recorded` : "Not recorded yet",
    },
    {
      label: "Outside age range",
      value: fmt(r.outOfRange),
      detail: `Eligible ${MIN_ELIGIBLE_AGE}–${MAX_ELIGIBLE_AGE}`,
      warning: r.outOfRange > 0,
    },
  ];
}

export type Section = { key: string; title: string; description: string; rows: BarRow[]; total: number };

/** The bar-chart breakdowns, in the order the report shows them. */
export function sections(r: Analysis, limits = { ngos: 8, provinces: 12 }): Section[] {
  const withNgo = r.total - r.noNgo;
  return [
    {
      key: "poor",
      title: "Poor level",
      description: "Committee rating · A+ is the poorest",
      total: r.total,
      rows: [
        ...POOR_LEVELS.map((level) => ({ label: level, value: r.poor[level] })),
        ...(r.poorNotSet > 0 ? [{ label: "Not set", value: r.poorNotSet, muted: true }] : []),
      ],
    },
    {
      key: "major",
      title: "Major",
      description: "Academic track from the home visit",
      total: r.total,
      rows: [
        { label: "Science", value: r.major.science },
        { label: "Social Science", value: r.major.social_science },
        ...(r.major.none > 0 ? [{ label: "Not reported", value: r.major.none, muted: true }] : []),
      ],
    },
    {
      key: "cert",
      title: "Poverty certificate",
      description: "As recorded at the home visit",
      total: r.total,
      rows: [
        { label: "Have", value: r.cert.yes },
        { label: "Don't have", value: r.cert.no },
        { label: "Not recorded", value: r.cert.none, muted: true },
      ],
    },
    {
      key: "age",
      title: "Age",
      description: `Eligible range is ${MIN_ELIGIBLE_AGE}–${MAX_ELIGIBLE_AGE}`,
      total: r.total,
      rows: [
        { label: `Under ${MIN_ELIGIBLE_AGE}`, value: r.ages.under, note: r.ages.under > 0 ? "outside range" : undefined },
        { label: `${MIN_ELIGIBLE_AGE}–19`, value: r.ages.a },
        { label: "20–22", value: r.ages.b },
        { label: `23–${MAX_ELIGIBLE_AGE}`, value: r.ages.c },
        { label: `Over ${MAX_ELIGIBLE_AGE}`, value: r.ages.over, note: r.ages.over > 0 ? "outside range" : undefined },
        ...(r.ages.unknown > 0 ? [{ label: "Unknown", value: r.ages.unknown, muted: true }] : []),
      ],
    },
    {
      key: "ngo",
      title: "NGO referrals",
      description: `${fmt(withNgo)} referred by ${fmt(r.ngos.size)} NGOs`,
      total: r.total,
      rows: [...topRows(r.ngos, limits.ngos), ...(r.noNgo > 0 ? [{ label: "No NGO", value: r.noNgo, muted: true }] : [])],
    },
    {
      key: "province",
      title: "Provinces",
      description: `Students come from ${fmt(r.provinces.size)} provinces`,
      total: r.total,
      rows: topRows(r.provinces, limits.provinces),
    },
  ];
}

/** One row of the student list, as exported. */
export function studentRow(s: StudentListItem) {
  return {
    code: s.student_code ?? "",
    name: `${s.first_name} ${s.last_name}`.trim(),
    gender: GENDERS.find((g) => g.key === s.gender)?.label ?? s.gender ?? "",
    age: getAge(s),
    province: s.provinces?.name_en ?? "",
    school: s.school_partners?.school_name ?? "",
    ngo: s.ngo_partners?.organization_name ?? "",
    major: getMajor(s) ?? "",
    poorLevel: s.committee_decisions?.poor_level ?? "",
    certificate: getLatestVisit(s)?.poverty_certificate ?? "",
  };
}

/** Date of birth (YYYY-MM-DD): what the student wrote on their application form, else the student record. */
export function getDob(s: StudentListItem): string | null {
  const dob = s.application_info?.dob || s.dob || null;
  return dob ? dob.slice(0, 10) : null;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** e.g. "10 January 2008", or null when unknown. */
export function formatDob(dob: string | null): string | null {
  if (!dob) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
  return m && month ? `${Number(m[3])} ${month} ${m[1]}` : dob;
}

/**
 * Village / commune / district / province: the application form's address
 * when the student filled one in, else the student record.
 */
export function getAddressParts(s: StudentListItem) {
  const app = s.application_info;
  const t = (v: string | null | undefined) => v?.trim() || "";
  if (app && (app.village || app.commune || app.district || app.province)) {
    return {
      village: t(app.village),
      commune: t(app.commune),
      district: t(app.district),
      province: t(app.province) || t(s.provinces?.name_en),
    };
  }
  return {
    village: t(s.village_name),
    commune: t(s.commune_name),
    district: t(s.district_name),
    province: t(s.provinces?.name_en),
  };
}

/** "Village, Commune, District, Province", skipping missing parts; null when nothing is known. */
export function getAddress(s: StudentListItem): string | null {
  const p = getAddressParts(s);
  return [p.village, p.commune, p.district, p.province].filter(Boolean).join(", ") || null;
}

/** Every field for the Excel lists (the on-screen/printed report keeps the compact STUDENT_COLUMNS). */
export function fullStudentRow(s: StudentListItem) {
  const address = getAddressParts(s);
  return {
    ...studentRow(s),
    dob: formatDob(getDob(s)) ?? "",
    bacII: s.bac_ii_grade ?? "",
    phone: s.phone ?? "",
    village: address.village,
    commune: address.commune,
    district: address.district,
    province: address.province,
    rejectionReason: s.committee_decisions?.rejection_reason ?? "",
  };
}

export const FULL_STUDENT_COLUMNS = [
  { key: "code", header: "Code", width: 12 },
  { key: "name", header: "Name", width: 26 },
  { key: "gender", header: "Gender", width: 11 },
  { key: "dob", header: "DOB", width: 18 },
  { key: "age", header: "Age", width: 7 },
  { key: "major", header: "Major", width: 15 },
  { key: "bacII", header: "BacII Result", width: 12 },
  { key: "phone", header: "Phone", width: 15 },
  { key: "village", header: "Village", width: 18 },
  { key: "commune", header: "Commune", width: 18 },
  { key: "district", header: "District", width: 18 },
  { key: "province", header: "Province", width: 18 },
  { key: "school", header: "School", width: 28 },
  { key: "ngo", header: "NGO", width: 26 },
  { key: "poorLevel", header: "Poor level", width: 11 },
  { key: "certificate", header: "Poverty certificate", width: 20 },
] as const satisfies readonly { key: keyof ReturnType<typeof fullStudentRow>; header: string; width: number }[];

export const REJECTION_REASON_COLUMN = { key: "rejectionReason", header: "Rejection reason", width: 50 } as const;

export const STUDENT_COLUMNS = [
  { key: "code", header: "Code", width: 12 },
  { key: "name", header: "Name", width: 26 },
  { key: "gender", header: "Gender", width: 11 },
  { key: "age", header: "Age", width: 7 },
  { key: "province", header: "Province", width: 18 },
  { key: "school", header: "School", width: 28 },
  { key: "ngo", header: "NGO", width: 26 },
  { key: "major", header: "Major", width: 15 },
  { key: "poorLevel", header: "Poor level", width: 11 },
  { key: "certificate", header: "Poverty certificate", width: 20 },
] as const satisfies readonly { key: keyof ReturnType<typeof studentRow>; header: string; width: number }[];
