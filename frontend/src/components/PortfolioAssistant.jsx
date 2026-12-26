import React, { useEffect, useRef, useState } from "react";
import { ArrowUp, X } from "lucide-react";
import { Link } from "react-router-dom";
import { spaceUrl } from "../lib/spaces";
import { slimFlux } from "../data/mock";
import AssistantReply from "./AssistantReply";
import CatRun, { CatIdle, CatPlay } from "./CatRun";
import { classify, publicReply } from "../lib/portfolioIntent";
import { saveSlimFluxDownloads } from "../lib/slimFluxDownloads";
import useSlimFluxDownloads from "../hooks/useSlimFluxDownloads";

const poses = ["sit", "lie", "nap"];
const games = ["wave", "pounce", "butterfly"];
function choose(items, previous) {
  const options = items.filter(item => item !== previous);
  return options[Math.floor(Math.random() * options.length)];
}

function CatLauncher() {
  const [pose, setPose] = useState(() => choose(poses));
  const [game, setGame] = useState(() => choose(games));
  function nextPose(event) {
    if (event.animationName.startsWith("cat-face-dir")) {
      setPose(choose(poses, pose));
      setGame(choose(games, game));
    }
  }
  return (
    <>
      <span className="assistant-cat" aria-hidden="true" onAnimationIteration={nextPose}>
        <span className="cat-run-stage"><CatRun /></span>
        <span className="cat-play-stage"><CatPlay game={game} /></span>
        <span className="cat-idle-stage"><CatIdle pose={pose} /></span>
      </span>
      <span className="cat-thought" aria-hidden="true">Why don't you pet me?</span>
    </>
  );
}

const api = (process.env.REACT_APP_BACKEND_URL || "").trim().replace(/\/+$/, "") + "/api";
const endpoint = api + "/assistant";
const emailPattern = /[\w.!#$%&'*+/=?^\x60{|}~-]+@[\w.-]+\.[a-z]{2,}\b/i;
const contactCommand = /^(?:please\s+)?(?:send(?:\s+(?:me|you|gunvanth))?\s+(?:a\s+)?(?:contact(?:\s+(?:form|message))?|contant|message|inquiry|email)|(?:open|show)\s+(?:the\s+)?contact\s+form)\b/i;

class ChatServiceError extends Error {}

const slimFluxName = /\b(?:sl[ui]m[\s-]*flux|slimslux)\b/i;
const websiteRequest = /\b(?:web\s*site|home\s*page|official site|official link|url|site link)\b/i;
const projectLinkRequest = /^(?:can you (?:send|share) (?:me )?|(?:send|share|give) me )?(?:the )?(?:slim\s*flux|slumflux|slimslux)(?:'s)?\s+(?:link|site)[?.! ]*$/i;

async function reply(messages, signal) {
  const question = messages.at(-1).content;
  const previous = messages.at(-2)?.content || "";
  const mentionsSlimFlux = slimFluxName.test(question);
  if ((mentionsSlimFlux && websiteRequest.test(question)) || projectLinkRequest.test(question.trim()) ||
      (slimFluxName.test(previous) && /^(?:and\s+)?(?:the|its|their)\s+(?:website|site|link|url)\s*[?.!]*$/i.test(question.trim()))) {
    return { answer: "You can find the SDK overview and documentation on the SlimFlux website.", linksToSlimFlux: true };
  }
  const local = publicReply(classify(question));
  if (local) return local;
  const response = await fetch(endpoint, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({messages}), signal});
  if (response.status === 429) throw new ChatServiceError("Too many questions in a short time. Try again in a minute.");
  if (response.status === 404 || response.status === 405 || (response.ok && !response.headers.get("content-type")?.includes("application/json"))) {
    throw new ChatServiceError("The chat API route is unavailable. Check the backend connection and try again.");
  }
  if (response.status === 503 && response.headers.get("content-type")?.includes("application/json")) {
    const failure = await response.json().catch(() => null);
    if (failure?.detail?.code === "assistant_provider_unconfigured") {
      throw new ChatServiceError("Model inference is unavailable on this deployment. Your question is ready to retry.");
    }
  }
  if (!response.ok) throw new ChatServiceError("The chat service is temporarily unavailable. Your question is ready to retry.");
  const data = await response.json();
  if (!data.answer) throw new Error("Empty answer");
  saveSlimFluxDownloads(data.downloads);
  const plain = data.answer.replace(/[*_`]/g, "");
  const employment = publicReply("current-role");
  if (/\b(?:i['’]m|i am|i live|i work|i reside) (?:currently )?(?:based |located )?in (?:bangalore|bengaluru)\b/i.test(plain)) {
    return publicReply("location");
  }
  if (employment && /\b(?:i am|i['’]m|i work as|my (?:role|title) is|gunvanth is|as an?)\s+(?:currently )?(?:an? )?(?:back[ -]?end|front[ -]?end|product|software|full[ -]?stack(?: AI)?) (?:engineer|developer)\b/i.test(plain)) {
    return employment;
  }
  // Older deployments may return the inference provider's biography.
  if (employment && /\b(?:i am|i['’]m|i work|my name is|my employer is)\b[^.!?\n]{0,100}\b(?:at nvidia|for nvidia|nemotron|an? (?:ai |language )model)\b/i.test(plain)) {
    return employment;
  }
  return {
    ...data,
    linksToSlimFlux: mentionsSlimFlux || data.sources?.some(source => /^slimflux(?:-|$)/.test(source.section)),
  };
}

function ContactDraft({ draft, onCancel }) {
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const pending = useRef(false);

  async function submit(event) {
    event.preventDefault();
    if (pending.current || sent) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    pending.current = true;
    setSending(true);
    setStatus("");
    try {
      const response = await fetch(api + "/contact", {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({ ...fields, subject: draft.subject })
      });
      const data = response.ok ? await response.json() : null;
      if (!data?.success) throw new Error("Submission failed");
      setSent(true);
      setStatus(data.email_sent === false ? "Inquiry saved. Email delivery is unavailable." : "Inquiry sent.");
    } catch {
      setStatus("I couldn't confirm delivery. Check your details and try again.");
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  return <form className="assistant-contact-draft" onSubmit={submit}>
    {!sent && <>
      <label>Name<input name="name" required defaultValue={draft.name} maxLength={100} /></label>
      <label>Reply email<input name="email" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" required defaultValue={draft.email} autoComplete="email" /></label>
      {/^[^@]+@(?:gamil|gmial)\.com$/i.test(draft.email) && <p>Did you mean gmail.com? Check your reply address before sending.</p>}
      <label>Project details<textarea name="message" required defaultValue={draft.message} maxLength={2000} rows={3} /></label>
      <div className="assistant-draft-actions">
        <button type="submit" className="folio-button" disabled={sending}>{sending ? "Sending..." : "Send inquiry"}</button>
        <button type="button" onClick={onCancel} disabled={sending}>Cancel</button>
      </div>
    </>}
    <div role="status">{status}</div>
  </form>;
}

export default function PortfolioAssistant() {
  const [open,setOpen] = useState(false);
  const [messages,setMessages] = useState([]);
  const downloadReply = useSlimFluxDownloads({
    enabled: open && messages.some(message => message.showsDownloads),
    bold: true,
  });
  const [draft,setDraft] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [inquiry, setInquiry] = useState(null);
  const [pageHidden, setPageHidden] = useState(
    () => typeof document !== "undefined" && document.hidden
  );
  const dockRef = useRef(null);
  const trigger = useRef(null);
  const input = useRef(null);
  const log = useRef(null);
  const pending = useRef(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    const onVis = () => setPageHidden(document.hidden);
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  useEffect(() => {
    const dock = dockRef.current;
    if (!open || !dock || !window.visualViewport) {
      dock?.style.removeProperty("--vv-height");
      return;
    }
    const vv = window.visualViewport;
    const syncViewport = () => {
      dock.style.setProperty("--vv-height", `${Math.round(vv.height)}px`);
    };
    syncViewport();
    vv.addEventListener("resize", syncViewport);
    vv.addEventListener("scroll", syncViewport);
    return () => {
      vv.removeEventListener("resize", syncViewport);
      vv.removeEventListener("scroll", syncViewport);
      dock.style.removeProperty("--vv-height");
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    input.current?.focus();
    // Wake sleeping Render free-tier backend while the visitor types.
    fetch(api + "/", { mode: "no-cors" }).catch(() => {});
  }, [open]);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [messages, busy, open, error, inquiry]);
  function close() {setOpen(false); trigger.current?.focus();}
  async function send(event) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || pending.current) return;
    const suppliedEmail = question.match(emailPattern)?.[0];
    if (suppliedEmail === question || contactCommand.test(question)) {
      const previousEmail = [...messages].reverse()
        .find(message => message.role === "user" && emailPattern.test(message.content))
        ?.content.match(emailPattern)?.[0];
      const message = question.match(/\b(?:saying|say)\s+([\s\S]+)$/i)?.[1]?.trim();
      setInquiry({
        name: inquiry?.name || "Portfolio visitor",
        email: suppliedEmail || inquiry?.email || previousEmail || "",
        subject: "Project inquiry",
        message: message || inquiry?.message || "",
      });
      setDraft("");
      setError("");
      return;
    }
    const previous = messages.filter(m => !m.failed);
    const next = [...previous,{role:"user",content:question}];
    setMessages(next); setDraft(""); setError(""); setBusy(true);
    const controller = new AbortController();
    pending.current = controller;
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      const history = next.slice(-7).map(({role, content, showsDownloads}) => ({
        role, content: showsDownloads && downloadReply ? downloadReply : content,
      }));
      const result = await reply(history, controller.signal);
      setMessages([...next, {
        role: "assistant", content: result.answer, sources: result.sources,
        showsDownloads: Boolean(result.downloads || result.sources?.some(source => source.section === "slimflux-downloads")),
        linksToSlimFlux: result.linksToSlimFlux,
      }]);
      if (result.contact_draft) setInquiry(result.contact_draft);
    } catch (failure) {
      setMessages(previous); setDraft(question);
      setError(controller.signal.aborted ? "The reply timed out. Your question is ready to retry." :
        failure instanceof ChatServiceError ? failure.message :
        "Chat is unavailable right now. Your question is ready to retry.");
    } finally {
      clearTimeout(timer); pending.current = null; setBusy(false);
    }
  }
  return <aside ref={dockRef} className="assistant-dock" onKeyDown={e => {if (e.key === "Escape" && open) close();}}>
    <section id="assistant-panel" className="assistant-panel" role="dialog" aria-labelledby="assistant-title" hidden={!open}>
      <header><h2 id="assistant-title">Chat with Gunvanth</h2><button aria-label="Close assistant" onClick={close}><X size={18}/></button></header>
      <div className="assistant-log" ref={log} role="log" aria-live="polite">
        <div className="assistant-turn" data-role="assistant">
          <span className="assistant-speaker">Gunvanth</span>
          <p>Hi I'm Gunvanth</p>
        </div>
        {messages.map((m,i) => <div key={i}>
          <div className="assistant-turn" data-role={m.role}>
            <span className="assistant-speaker">{m.role === "user" ? "You" : "Gunvanth"}</span>
            {m.role === "assistant" ? <AssistantReply content={m.showsDownloads && downloadReply ? downloadReply : m.content} /> : <p>{m.content}</p>}
            {m.linksToSlimFlux && (
              <a className="folio-link" href={slimFlux.website} target="_blank" rel="noopener noreferrer">Visit SlimFlux</a>
            )}
          </div>
          {m.sources?.length > 0 && <details className="assistant-sources">
            <summary>Portfolio sources</summary>
            <ul>{m.sources.map(source => <li key={source.id}><Link to={spaceUrl(source.section === "projects-overview" ? "work" : source.source)} onClick={close}>{source.title}</Link></li>)}</ul>
          </details>}
        </div>)}
        {busy && messages.at(-1)?.role === "user" && <p>Thinking...</p>}{error && <p>{error}</p>}
        {inquiry && <ContactDraft key={JSON.stringify(inquiry)} draft={inquiry} onCancel={() => setInquiry(null)} />}
      </div>
      <form className="assistant-composer" onSubmit={send}>
        <textarea aria-label="Your question" placeholder="Ask a question..." ref={input} rows={2} maxLength={2000}
          enterKeyHint="send"
          value={draft} onChange={e => setDraft(e.target.value)} disabled={busy}
          onKeyDown={e => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (e.currentTarget.form?.requestSubmit) e.currentTarget.form.requestSubmit();
              else send(e);
            }
          }} />
        <button type="submit" aria-label="Send question" disabled={busy || !draft.trim()}><ArrowUp size={18}/></button>
      </form>
    </section>
    <button ref={trigger} className="assistant-launch" data-cat={!open ? "ready" : undefined} data-paused={open || pageHidden ? "true" : undefined} aria-label={open ? "Close chat" : "Open assistant"} aria-controls="assistant-panel" aria-expanded={open} onClick={() => open ? close() : setOpen(true)}>{open ? <X size={21}/> : <CatLauncher/>}</button>
  </aside>;
}
