import React from "react";
import ReactDOM from "react-dom/client";
import { LOGO } from "./logo.js";
import { criarShim } from "./claude-shim.js";

window.React = React;
window.ReactDOM = ReactDOM;
window.LOGO = LOGO;
const shim = criarShim();
if (shim) {
  window.claude = shim;
  import("./app.jsx");
} else {
  document.getElementById("root").innerHTML =
    '<div class="center-loading full" style="color:#CFC3A6;padding:24px;text-align:center">Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY (veja o README).</div>';
}
