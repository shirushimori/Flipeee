import { setSetting, syncNow, verifyAuth } from "./storage";
import { icon } from "./icons";
import { t } from "./i18n";
import { toast } from "./ui";

type ClerkUser = {
  id: string;
  fullName?: string | null;
  primaryEmailAddress?: { emailAddress: string } | null;
};

type ClerkLike = {
  load: (opts?: unknown) => Promise<void>;
  signOut: () => Promise<void>;
  user: ClerkUser | null;
  session: { getToken: () => Promise<string | null> } | null;
  addListener: (cb: () => void) => void;
  mountSignIn?: (el: HTMLElement, opts?: unknown) => void;
  openSignIn?: (opts?: unknown) => void;
};

export interface AuthCallbacks {
  onSignedIn: (name: string) => void;
  onSignedOut: () => void;
}

let clerk: ClerkLike | null = null;
let callbacks: AuthCallbacks | null = null;
let currentUserId: string | null = null;

function $(id: string): HTMLElement | null {
  return document.getElementById(id);
}

function hideLoading() {
  $("login-loading")?.classList.add("hidden");
}

function showLoading() {
  $("login-loading")?.classList.remove("hidden");
}

export function isSignedIn(): boolean {
  return !!clerk?.user && !!clerk?.session;
}

export function getUserId(): string | null {
  return currentUserId;
}

export async function getAuthToken(): Promise<string | null> {
  if (!clerk?.session) return null;
  try {
    return await clerk.session.getToken();
  } catch {
    return null;
  }
}

function tr(key: string): string {
  return t(document.documentElement.lang === "ja" ? "ja" : "en", key);
}

function setSyncStatus(text: string) {
  const el = $("sync-status");
  if (el) el.textContent = text;
}

function displayName(user: ClerkUser): string {
  return user.fullName || user.primaryEmailAddress?.emailAddress || "Signed in";
}

function renderSignedIn(user: ClerkUser) {
  const mount = $("clerk-mount");
  if (!mount) return;
  mount.innerHTML = `
    <div class="account-row surface-low" style="width:100%">
      <div class="account-avatar" data-avatar></div>
      <div class="account-text">
        <div class="title-medium">${escape(user.fullName || "Signed in")}</div>
        <div class="body-medium muted">${escape(user.primaryEmailAddress?.emailAddress || user.id)}</div>
      </div>
      <button class="tonal-button small" id="clerk-signout">Log out</button>
    </div>`;
  const avatar = mount.querySelector<HTMLElement>("[data-avatar]");
  if (avatar) avatar.innerHTML = icon("person", 24);
  mount.querySelector("#clerk-signout")?.addEventListener("click", () => void signOut());
}

function renderSignedOut(message?: string) {
  const mount = $("clerk-mount");
  if (!mount) return;
  if (!message) {
    mount.innerHTML = "";
    return;
  }
  mount.innerHTML = `<p class="body-medium muted" style="text-align:center">${escape(message)}</p>`;
}

function escape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function handleAuth() {
  if (clerk?.user && clerk.session) {
    currentUserId = clerk.user.id;
    await setSetting("user_id", clerk.user.id, false);
    hideLoading();
    renderSignedIn(clerk.user);
    setSyncStatus(tr("signedIn"));
    callbacks?.onSignedIn(displayName(clerk.user));
    const token = await getAuthToken();
    if (token) {
      try {
        const uid = await verifyAuth(token);
        currentUserId = uid;
      } catch {
        // バックエンド検証が未設定でもローカル利用は継続する
      }
    }
  } else {
    currentUserId = null;
    setSyncStatus(tr("localOnly"));
    callbacks?.onSignedOut();
    if (clerk) mountSignIn();
  }
}

function mountSignIn() {
  const mount = $("clerk-mount");
  if (!mount || !clerk) return;
  mount.innerHTML = "";
  try {
    if (clerk.mountSignIn) {
      const styles = getComputedStyle(document.documentElement);
      const read = (name: string) => styles.getPropertyValue(name).trim();
      clerk.mountSignIn(mount, {
        appearance: {
          variables: {
            colorPrimary: read("--primary"),
            colorBackground: read("--surface-container-low"),
            colorText: read("--on-surface"),
            colorInputBackground: read("--surface"),
            colorInputText: read("--on-surface"),
            borderRadius: "10px",
            fontFamily: "Roboto Flex, sans-serif",
          },
        },
      });
      return;
    }
  } catch {
    // フォールバックへ
  }
  try {
    clerk.openSignIn?.();
  } catch {
    mount.innerHTML = '<p class="body-medium muted">Unable to open the Clerk sign-in form.</p>';
  }
}

export async function initAuth(cb: AuthCallbacks) {
  callbacks = cb;

  const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim();
  if (!key) {
    hideLoading();
    renderSignedOut("Clerk is not configured. Set VITE_CLERK_PUBLISHABLE_KEY to enable account login.");
    callbacks.onSignedOut();
    return;
  }

  showLoading();
  try {
    await loadClerkScript();
    const Ctor = (window as unknown as { Clerk: new (key: string) => ClerkLike }).Clerk;
    clerk = new Ctor(key);
    await clerk.load();
    clerk.addListener(() => void handleAuth());
    await handleAuth();
  } catch {
    hideLoading();
    renderSignedOut("Clerk could not be loaded. Check your network connection and publishable key.");
    callbacks.onSignedOut();
  }
}

function loadClerkScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if ((window as unknown as { Clerk?: unknown }).Clerk) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[data-clerk="1"]');
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("Clerk load error")));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/@clerk/clerk-js@5/dist/clerk.browser.js";
    script.async = true;
    script.crossOrigin = "anonymous";
    script.dataset.clerk = "1";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Clerk load error"));
    document.head.appendChild(script);
  });
}

export async function signOut() {
  try {
    await clerk?.signOut();
    currentUserId = null;
    await setSetting("user_id", "", false);
    callbacks?.onSignedOut();
    setSyncStatus(tr("localOnly"));
    renderSignedOut();
    mountSignIn();
    toast("Signed out.");
  } catch {
    toast("Sign out failed.");
  }
}

export async function runSync() {
  const token = await getAuthToken();
  if (!token) {
    toast("Sign in to sync.");
    return;
  }
  setSyncStatus(tr("syncing"));
  try {
    const result = await syncNow(token);
    setSyncStatus(`${tr("synced")} ↑${result.pushed} ↓${result.pulled}`);
    toast(`Sync complete. Pushed ${result.pushed}, pulled ${result.pulled}.`);
  } catch (error) {
    setSyncStatus(tr("syncFailed"));
    toast("Sync failed: " + (error instanceof Error ? error.message : String(error)));
  }
}

export async function tryAutoSync() {
  if (!isSignedIn()) return;
  try {
    const token = await getAuthToken();
    if (!token) return;
    const result = await syncNow(token);
    setSyncStatus(`${tr("synced")} ↑${result.pushed} ↓${result.pulled}`);
  } catch {
    // オフライン時は静かに失敗する
  }
}
