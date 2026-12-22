import type { ProjectAttachmentCategory } from "@/types/project";

/** Labels of the project attachment categories. */
export const PROJECT_ATTACHMENT_LABELS: Record<ProjectAttachmentCategory, string> = {
  offers: "العروض",
};

/** The categories in display order. */
export const PROJECT_ATTACHMENT_CATEGORIES: readonly ProjectAttachmentCategory[] = ["offers"];
