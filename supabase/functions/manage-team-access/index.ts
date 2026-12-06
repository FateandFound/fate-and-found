import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) throw new Error("Team access service is not configured.");

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sign in is required." }, 401);

    const callerClient = createClient(url, anonKey, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: callerData, error: callerError } = await callerClient.auth.getUser(token);
    if (callerError || !callerData.user) return json({ error: "Your session is invalid. Please sign in again." }, 401);
    const { data: isOwner, error: ownerError } = await callerClient.rpc("is_fate_found_owner");
    if (ownerError || isOwner !== true) return json({ error: "Only an authorised Owner can manage team access." }, 403);

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json();
    const action = String(body.action || "");
    const email = String(body.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid employee email address." }, 400);
    if (["fateandfound1@gmail.com", "keianamw@gmail.com", "rukumoanaoneroawainohu@gmail.com"].includes(email)) {
      return json({ error: "The three Owner accounts are protected and cannot be changed here." }, 400);
    }

    if (action === "invite") {
      const { data: existing, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (listError) throw listError;
      const existingUser = existing.users.find((user) => user.email?.toLowerCase() === email);
      let invitedUser = existingUser;
      if (!existingUser) {
        const { data: invitation, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email);
        if (inviteError) throw inviteError;
        invitedUser = invitation.user;
      }
      const { error: upsertError } = await admin.from("team_members").upsert({
        email,
        display_name: email,
        auth_user_id: invitedUser?.id ?? null,
        role: "employee",
        is_active: true,
        created_by: callerData.user.id,
      }, { onConflict: "email" });
      if (upsertError) throw upsertError;
      return json({ success: true, message: existingUser ? "Existing account granted employee dashboard access." : "Invitation sent. The employee can set their password using the invitation email." });
    }

    if (action === "remove") {
      const { data: member, error: memberError } = await admin.from("team_members").select("role").eq("email", email).maybeSingle();
      if (memberError) throw memberError;
      if (!member || member.role !== "employee") return json({ error: "Only employee accounts can be removed here." }, 400);
      const { data: users, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (usersError) throw usersError;
      const user = users.users.find((item) => item.email?.toLowerCase() === email);
      if (user) {
        const { error: banError } = await admin.auth.admin.updateUserById(user.id, { ban_duration: "876000h" });
        if (banError) throw banError;
      }
      const { error: deleteError } = await admin.from("team_members").delete().eq("email", email);
      if (deleteError) throw deleteError;
      return json({ success: true, message: "Employee dashboard access has been removed." });
    }

    return json({ error: "Unsupported team action." }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Team access request failed.";
    return json({ error: message }, 400);
  }
});
