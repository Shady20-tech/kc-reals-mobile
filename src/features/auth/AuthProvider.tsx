import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AppState } from "react-native";
import type { Session } from "@supabase/supabase-js";

import { authRedirectUrl, supabase } from "@/lib/supabase";
import type { AgentProfile, Membership, Profile } from "@/lib/types";

WebBrowser.maybeCompleteAuthSession();

type AuthContextValue = {
  session: Session | null;
  profile: Profile | null;
  memberships: Membership[];
  agentProfile: AgentProfile | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: {
    email: string;
    password: string;
    fullName: string;
    phone: string;
    accountType: "buyer" | "landlord" | "agent";
    dateOfBirth: string;
    permanentResidency?: "true" | "false";
  }) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resetPassword: (input: { email: string; token: string; password: string }) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  signInWithProvider: (provider: "google" | "facebook") => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [agentProfile, setAgentProfile] = useState<AgentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAccount = useCallback(async (nextSession: Session | null) => {
    setSession(nextSession);
    if (!nextSession?.user) {
      setProfile(null);
      setMemberships([]);
      setAgentProfile(null);
      setError(null);
      return;
    }

    const userId = nextSession.user.id;
    const [profileResult, membershipResult, agentResult] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("real_estate_memberships").select("*").eq("user_id", userId),
      supabase.from("agent_profiles").select("*").eq("user_id", userId).maybeSingle(),
    ]);

    if (profileResult.error) throw profileResult.error;
    setProfile(profileResult.data);
    setMemberships(membershipResult.data ?? []);
    setAgentProfile(agentResult.data ?? null);
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const { data } = await supabase.auth.getSession();
      await loadAccount(data.session);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your account.");
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, [loadAccount]);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (mounted) await loadAccount(data.session);
      } catch (cause) {
        if (mounted)
          setError(cause instanceof Error ? cause.message : "Could not restore your session.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void loadAccount(nextSession).catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : "Could not refresh your account.");
      });
    });

    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
      appState.remove();
    };
  }, [loadAccount, refresh]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (signInError) throw signInError;
      await loadAccount(data.session);
    },
    [loadAccount],
  );

  const signUp = useCallback(
    async (input: {
      email: string;
      password: string;
      fullName: string;
      phone: string;
      accountType: "buyer" | "landlord" | "agent";
      dateOfBirth: string;
      permanentResidency?: "true" | "false";
    }) => {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: input.email.trim().toLowerCase(),
        password: input.password,
        options: {
          data: {
            full_name: input.fullName,
            account_type: input.accountType,
            date_of_birth: input.dateOfBirth,
            phone: input.phone,
            permanent_residency: input.permanentResidency,
          },
          emailRedirectTo: authRedirectUrl(),
        },
      });
      if (signUpError) throw signUpError;
      if (data.session) await loadAccount(data.session);
      return { needsEmailConfirmation: !data.session };
    },
    [loadAccount],
  );

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    await loadAccount(null);
  }, [loadAccount]);

  const sendPasswordReset = useCallback(async (email: string) => {
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      { redirectTo: authRedirectUrl() },
    );
    if (resetError) throw resetError;
  }, []);

  const resetPassword = useCallback(
    async (input: { email: string; token: string; password: string }) => {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: input.email.trim().toLowerCase(),
        token: input.token,
        type: "recovery",
      });
      if (verifyError) throw verifyError;
      const { error: updateError } = await supabase.auth.updateUser({
        password: input.password,
      });
      if (updateError) throw updateError;
      await refresh();
    },
    [refresh],
  );

  const updatePassword = useCallback(
    async (password: string) => {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      await refresh();
    },
    [refresh],
  );

  const signInWithProvider = useCallback(
    async (provider: "google" | "facebook") => {
      const redirectTo = authRedirectUrl();
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (oauthError) throw oauthError;
      if (!data.url) throw new Error("The sign-in provider did not return a URL.");

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type !== "success") return;

      const parsed = Linking.parse(result.url);
      const code = typeof parsed.queryParams?.code === "string" ? parsed.queryParams.code : null;
      if (!code) throw new Error("The sign-in provider did not return a code.");

      const { data: exchanged, error: exchangeError } =
        await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError) throw exchangeError;
      await loadAccount(exchanged.session);
    },
    [loadAccount],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      profile,
      memberships,
      agentProfile,
      loading,
      refreshing,
      error,
      refresh,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      resetPassword,
      updatePassword,
      signInWithProvider,
    }),
    [
      session,
      profile,
      memberships,
      agentProfile,
      loading,
      refreshing,
      error,
      refresh,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      resetPassword,
      updatePassword,
      signInWithProvider,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider.");
  return context;
}
