import { createFileRoute } from "@tanstack/react-router";
import { EntryPage } from "../EntryPage";

export const Route = createFileRoute("/")({ component: EntryPage });
