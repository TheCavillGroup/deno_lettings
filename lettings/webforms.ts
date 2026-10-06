import { DOMParser, type HTMLDocument } from "@b-fuze/deno-dom";

const SKIP_INPUT_TYPES = ["submit", "button", "image", "file", "reset"];

/** Parse HTML into a deno-dom document. */
export function parseHtml(html : string) : HTMLDocument {
    return new DOMParser().parseFromString(html, "text/html");
}

/** `name -> value` of every hidden input, optionally scoped under `selector`. */
export function hiddenInputs(doc : HTMLDocument, selector = "") : Record<string, string> {
    const inputs : Record<string, string> = {};
    for(const el of doc.querySelectorAll(`${selector} input[type=hidden]`)) {
        const name = el.getAttribute("name");
        if(!name) continue;
        inputs[name] = el.getAttribute("value") ?? "";
    }
    return inputs;
}

/**
 * Serialise a form the way a browser would submit it: unchecked checkboxes/radios and
 * submit/button/file inputs are skipped, selects use their selected option (or the first).
 * `action` is the raw attribute, resolve it against the page URL.
 *
 * @example
 * ```ts
 * const { action, fields } = collectForm(page.doc);
 * fields.get("__VIEWSTATE");
 * ```
 */
export function collectForm(doc : HTMLDocument, selector = "#Form1") : { action : string, fields : URLSearchParams } {
    const form = doc.querySelector(selector);
    if(!form) throw new Error("Form not found");

    const fields = new URLSearchParams();

    for(const el of form.querySelectorAll("input, select, textarea")) {
        const name = el.getAttribute("name");
        if(!name || el.hasAttribute("disabled")) continue;

        if(el.tagName === "INPUT") {
            const type = (el.getAttribute("type") ?? "text").toLowerCase();
            if(SKIP_INPUT_TYPES.includes(type)) continue;
            if(type === "checkbox" || type === "radio") {
                if(!el.hasAttribute("checked")) continue;
                fields.append(name, el.getAttribute("value") ?? "on");
            } else {
                fields.append(name, el.getAttribute("value") ?? "");
            }
        } else if(el.tagName === "SELECT") {
            const selected = [...el.querySelectorAll("option[selected]")];
            const options = selected.length > 0 ? selected : [...el.querySelectorAll("option")].slice(0, 1);
            for(const opt of el.hasAttribute("multiple") ? options : options.slice(0, 1)) {
                fields.append(name, opt.getAttribute("value") ?? opt.textContent);
            }
        } else {
            fields.append(name, el.textContent);
        }
    }

    return { action: form.getAttribute("action") ?? "", fields };
}

/**
 * Pull a JSON literal assigned to `var name = ...;` out of inline page script. IRE renders a lot of
 * dashboard data this way.
 *
 * @example
 * ```ts
 * const page = await session.page("/MoveMeIn/Default.aspx");
 * jsVar<{ HistoryLength : string }>(page.html, "MMIAgentStats")?.HistoryLength; // "This Month"
 * ```
 */
export function jsVar<T>(html : string, name : string) : T | undefined {
    const match = html.match(new RegExp(`var ${name} = (.*?);\\s*$`, "m"));
    if(!match) return undefined;
    return JSON.parse(match[1]) as T;
}
