"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CustomSectionsEditor, Field, Group, PhotoList } from "@/components/report-editor/ReportEditorParts";
import { IS_PHOTO_SLOTS, IS_TEXTS, type ISPhotoSlot, type ISReportContent, type ISTextKey } from "@/features/is-report/content";
import { DEFAULT_PREPARED_BY, DEFAULT_SUBTITLE, DEFAULT_TITLE } from "@/features/is-report/model";

type Update = (patch: (c: ISReportContent) => ISReportContent) => void;

/**
 * Side panel of the Information Sessions Report: the title, staff text,
 * photos and extra sections. The figures are not editable — they come from
 * the cycle's sessions and registrations.
 */
export function ISReportEditor({ content, cycleName, update }: { content: ISReportContent; cycleName: string; update: Update }) {
  const text = (k: ISTextKey) => <TextField k={k} content={content} update={update} />;
  const photos = (slot: ISPhotoSlot) => <PhotoField slot={slot} content={content} update={update} />;
  return (
    <div className="space-y-3">
      <p className="rounded-xl border bg-card px-4 py-3 text-xs text-muted-foreground">
        Figures are calculated from {cycleName}&apos;s sessions and registrations. Add your own title, text and photos here — the report updates as you type. Click
        <strong className="font-semibold text-foreground"> Save </strong>
        to keep your changes.
      </p>
      <Group title="Cover" defaultOpen>
        <Field label="Title">
          <Input value={content.title ?? ""} placeholder={DEFAULT_TITLE} onChange={(e) => update((c) => ({ ...c, title: e.target.value }))} maxLength={120} />
        </Field>
        <Field label="Subtitle">
          <Input value={content.subtitle ?? ""} placeholder={DEFAULT_SUBTITLE} onChange={(e) => update((c) => ({ ...c, subtitle: e.target.value }))} maxLength={160} />
        </Field>
        <Field label="Prepared by">
          <Input value={content.preparedBy ?? ""} placeholder={DEFAULT_PREPARED_BY} onChange={(e) => update((c) => ({ ...c, preparedBy: e.target.value }))} maxLength={160} />
        </Field>
        {photos("cover")}
      </Group>

      <Group title="Introduction">
        {text("intro")}
        {text("method")}
        {photos("intro")}
      </Group>

      <Group title="Photos of the sessions">{photos("sessions")}</Group>

      <Group title="Comments on the figures">
        {text("summary_comment")}
        {text("sessions_comment")}
        {text("registrants_comment")}
        {text("schools_comment")}
      </Group>

      <Group title="Your own sections">
        <CustomSectionsEditor
          list={content.custom ?? []}
          onChange={(next) => update((c) => ({ ...c, custom: next }))}
          hint="Add any extra chapter — e.g. a school visit story, feedback from students or partners. They print before the recommendations."
        />
      </Group>

      <Group title="Recommendations and conclusion">
        {text("recommendations")}
        {text("conclusion")}
        {photos("conclusion")}
      </Group>
    </div>
  );
}

function TextField({ k, content, update }: { k: ISTextKey; content: ISReportContent; update: Update }) {
  const meta = IS_TEXTS[k];
  return (
    <Field label={meta.label}>
      <Textarea
        value={content.texts?.[k] ?? ""}
        placeholder={meta.hint}
        rows={k === "intro" || k === "recommendations" ? 5 : 3}
        maxLength={8000}
        onChange={(e) => update((c) => ({ ...c, texts: { ...c.texts, [k]: e.target.value } }))}
      />
    </Field>
  );
}

function PhotoField({ slot, content, update }: { slot: ISPhotoSlot; content: ISReportContent; update: Update }) {
  const meta = IS_PHOTO_SLOTS[slot];
  return (
    <PhotoList
      label={meta.label}
      max={meta.max}
      photos={content.photos?.[slot] ?? []}
      onChange={(next) => update((c) => ({ ...c, photos: { ...c.photos, [slot]: next } }))}
    />
  );
}
