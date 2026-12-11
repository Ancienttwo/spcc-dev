import "./style.css";
import { renderEntryPage } from "./page";

const root = document.getElementById("app");
if (root) renderEntryPage(document, root);
