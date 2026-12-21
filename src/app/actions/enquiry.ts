"use server";
import { EnquiryValidationError, getSiteConfig, submitEnquiry } from "@/lib/data";
import { EnquiryIntent } from "@/lib/data/schemas";
import { fill } from "@/lib/text";

export type EnquiryField = "name" | "phone" | "email" | "message";

export type EnquiryState =
  | { status: "idle" }
  | { status: "success"; reference: string; demo?: boolean }
  | {
      status: "error";
      /** Field-level messages from content, or a form-level message. */
      fieldErrors: Partial<Record<EnquiryField, string>>;
      message?: string;
      /** Submitted values, so the form keeps what the visitor typed. */
      values: Record<string, string>;
    };

const FIELDS = ["name", "phone", "email", "message", "intent", "projectId", "unitId", "website"] as const;

export async function sendEnquiry(_prev: EnquiryState, formData: FormData): Promise<EnquiryState> {
  const values = Object.fromEntries(FIELDS.map((k) => [k, String(formData.get(k) ?? "")]));
  const intent = EnquiryIntent.safeParse(values.intent);
  const { labels, contact } = await getSiteConfig();
  try {
    const result = await submitEnquiry({
      name: values.name,
      phone: values.phone,
      email: values.email,
      message: values.message || undefined,
      intent: intent.success ? intent.data : "general",
      projectId: values.projectId || undefined,
      unitId: values.unitId || undefined,
      website: values.website,
    });
    return { status: "success", reference: result.reference, demo: result.demo };
  } catch (error) {
    if (error instanceof EnquiryValidationError) {
      const fieldErrors: Partial<Record<EnquiryField, string>> = {};
      for (const key of Object.keys(error.fieldErrors)) {
        if (key in labels.form.errors) fieldErrors[key as EnquiryField] = labels.form.errors[key as EnquiryField];
      }
      // A filled honeypot or a tampered hidden field: answer like a failure, without detail.
      const message = Object.keys(fieldErrors).length ? undefined : fill(labels.form.error, { phone: contact.phones[0].number });
      return { status: "error", fieldErrors, message, values };
    }
    console.error("Enquiry could not be sent", error);
    return {
      status: "error",
      fieldErrors: {},
      message: fill(labels.form.error, { phone: contact.phones[0].number }),
      values,
    };
  }
}
