import { createFileRoute } from "@tanstack/react-router";
import { WalkPage } from "../WalkPage";

export const Route = createFileRoute("/walk")({ component: WalkPage });
