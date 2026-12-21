"use client";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { CircleCheck, X } from "lucide-react";
import { sendEnquiry, type EnquiryField, type EnquiryState } from "@/app/actions/enquiry";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { usePlotParam } from "@/hooks/use-plot-param";
import { fill } from "@/lib/text";
import { cn } from "@/lib/utils";
import type { EnquiryIntent, SiteLabels } from "@/lib/data/types";

type Props = {
  labels: Pick<SiteLabels, "form" | "plotNo">;
  projectId: string | null;
  /** unit id → plot number, to name the plot picked on the layout. */
  unitNumbers: Record<string, number>;
};

const initial: EnquiryState = { status: "idle" };

export function EnquiryForm(props: Props) {
  // A new key gives a fresh, empty form after the demo pop-up closes.
  const [round, setRound] = useState(0);
  return <EnquiryFormBody key={round} {...props} onReset={() => setRound((r) => r + 1)} />;
}

function EnquiryFormBody({ labels, projectId, unitNumbers, onReset }: Props & { onReset: () => void }) {
  const f = labels.form;
  const [state, action, pending] = useActionState(sendEnquiry, initial);
  const [plotId, setPlotId] = usePlotParam();
  const unitId = plotId && plotId in unitNumbers ? plotId : null;
  const values = state.status === "error" ? state.values : {};
  const errors: Partial<Record<EnquiryField, string>> = state.status === "error" ? state.fieldErrors : {};

  if (state.status === "success") {
    if (state.demo) return <DemoNotice labels={f.demoNotice} onClose={onReset} />;
    return (
      <div role="status" className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-card p-6 sm:p-8">
        <CircleCheck className="size-10 text-available-strong" aria-hidden />
        <h3 className="text-2xl font-semibold">{f.successTitle}</h3>
        <p className="text-muted-foreground">{fill(f.successBody, { reference: state.reference })}</p>
      </div>
    );
  }

  return (
    <form action={action} noValidate className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-8">
      {projectId && <input type="hidden" name="projectId" value={projectId} />}
      {unitId && <input type="hidden" name="unitId" value={unitId} />}
      {/* Honeypot: hidden from people and assistive tech; bots fill it. */}
      <div aria-hidden className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label>
          Website <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>

      {unitId && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-secondary px-4 py-2 text-secondary-foreground">
          <p className="font-medium">
            {labels.plotNo} <span className="tabular">{unitNumbers[unitId]}</span>
          </p>
          <Button type="button" variant="ghost" size="icon-sm" onClick={() => setPlotId(null)} aria-label={f.removePlot} title={f.removePlot}>
            <X aria-hidden />
          </Button>
        </div>
      )}

      <IntentChoice labels={f} defaultValue={(values.intent as EnquiryIntent) || "price"} />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field name="name" label={f.name} error={errors.name}>
          {(p) => <Input {...p} autoComplete="name" placeholder={f.placeholders.name} defaultValue={values.name} required />}
        </Field>
        <Field name="phone" label={f.phone} hint={f.phoneHint} error={errors.phone}>
          {(p) => <Input {...p} type="tel" inputMode="tel" autoComplete="tel" placeholder={f.placeholders.phone} defaultValue={values.phone} required />}
        </Field>
      </div>
      <Field name="email" label={f.email} optional={f.optional} error={errors.email}>
        {(p) => <Input {...p} type="email" autoComplete="email" placeholder={f.placeholders.email} defaultValue={values.email} />}
      </Field>
      <Field name="message" label={f.message} optional={f.optional} error={errors.message}>
        {(p) => <Textarea {...p} rows={4} maxLength={1000} placeholder={f.placeholders.message} defaultValue={values.message} />}
      </Field>

      {state.status === "error" && state.message && (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          {state.message}
        </p>
      )}

      <Button type="submit" size="lg" disabled={pending} aria-disabled={pending}>
        {pending ? f.submitting : f.submit}
      </Button>
      <p className="text-sm text-muted-foreground">{f.consent}</p>
    </form>
  );
}

type FieldProps = {
  name: EnquiryField;
  label: string;
  optional?: string;
  hint?: string;
  error?: string;
  children: (props: {
    id: string;
    name: string;
    "aria-invalid"?: boolean;
    "aria-describedby"?: string;
    className: string;
  }) => React.ReactNode;
};

/** Label above, hint and error below, wired for screen readers. */
function Field({ name, label, optional, hint, error, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>
        {label}
        {optional && <span className="font-normal text-muted-foreground">({optional})</span>}
      </Label>
      {children({
        id,
        name,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": [errorId, hintId].filter(Boolean).join(" ") || undefined,
        className: "h-11 text-base",
      })}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : (
        hint && (
          <p id={hintId} className="text-sm text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

function IntentChoice({ labels, defaultValue }: { labels: SiteLabels["form"]; defaultValue: EnquiryIntent }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{labels.intent}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {(Object.entries(labels.intents) as [EnquiryIntent, string][]).map(([value, text]) => (
          <label
            key={value}
            className={cn(
              "flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-input px-3 text-sm font-medium",
              "has-checked:border-primary has-checked:bg-secondary has-checked:text-secondary-foreground",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
            )}
          >
            <input type="radio" name="intent" value={value} defaultChecked={value === defaultValue} className="size-4 accent-primary" />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Demo mode: a pop-up saying nothing was saved, then the form comes back
 * (empty) when it is closed, so the flow can be shown again.
 */
// TODO(DEMO-REPLACE): shown only while enquiries are not delivered anywhere (demo mode).
function DemoNotice({ labels, onClose }: { labels: SiteLabels["form"]["demoNotice"]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-[min(92vw,26rem)] rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl backdrop:bg-black/50 sm:p-8"
    >
      <div className="flex flex-col items-start gap-3">
        <h3 id={titleId} className="text-2xl font-semibold">{labels.title}</h3>
        <p className="text-muted-foreground">{labels.body}</p>
        <Button type="button" size="lg" className="mt-2 self-stretch" onClick={() => ref.current?.close()}>
          {labels.close}
        </Button>
      </div>
    </dialog>
  );
}
