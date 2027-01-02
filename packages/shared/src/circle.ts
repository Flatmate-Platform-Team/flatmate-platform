export type CirclePerson = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  matched: boolean;
  state: "NONE" | "INCOMING" | "SENT" | "FRIENDS";
  memberships: { householdId: string; status: "INVITED" | "ACTIVE" }[];
};
type CircleHome = { id: string; name: string };
type CircleData = { people: CirclePerson[]; homes: CircleHome[] };
type CircleSnapshot = CircleData & { loading: boolean; error: string; busy: string };
type Requester = <T>(path: string, init?: RequestInit) => Promise<T>;
type CircleAction = {
  label: string;
  path: string;
  method: "POST" | "DELETE";
  body?: string;
  secondary?: boolean;
};
export function circleOptions(p: CirclePerson, homes: CircleHome[]) {
  const actions: CircleAction[] = [];
  const labels: string[] = [];
  const base = "/friends/" + encodeURIComponent(p.id);
  if (p.state === "NONE") {
    labels.push("Mutual match");
    actions.push({ label: "Add friend", path: base + "/request", method: "POST" });
  } else if (p.state === "INCOMING" || p.state === "SENT") {
    const incoming = p.state === "INCOMING";
    labels.push(incoming ? "Wants to be friends" : "Request sent");
    if (incoming) actions.push({ label: "Accept", path: base + "/accept", method: "POST" });
    actions.push({
      label: incoming ? "Decline" : "Cancel request",
      path: base + "/request",
      method: "DELETE",
      secondary: true,
    });
  } else {
    labels.push("Friends");
    for (const home of homes) {
      const member = p.memberships.find((m) => m.householdId === home.id);
      if (member)
        labels.push((member.status === "ACTIVE" ? "Member of " : "Invited to ") + home.name);
      else
        actions.push({
          label: "Invite to " + home.name,
          path: "/households/" + encodeURIComponent(home.id) + "/invitations",
          method: "POST",
          body: JSON.stringify({ userId: p.id }),
        });
    }
  }
  return { label: labels.join(" · "), actions };
}

// One subscription per screen, regardless of how many matches are visible.
export function createCircleStore(request: Requester) {
  let state: CircleSnapshot = { people: [], homes: [], loading: true, error: "", busy: "" };
  const listeners = new Set<() => void>();
  let version = 0;
  function update(changes: Partial<CircleSnapshot>) {
    state = { ...state, ...changes };
    listeners.forEach((fn) => fn());
  }
  async function refresh() {
    if (state.busy) return;
    const seq = ++version;
    update({ loading: true, error: "" });
    try {
      const result = await request<CircleData>("/friends/circle");
      if (seq !== version) return;
      const order = { INCOMING: 0, SENT: 1, FRIENDS: 2, NONE: 3 };
      update({
        people: [...result.people].sort((a, b) => order[a.state] - order[b.state]),
        homes: result.homes,
        loading: false,
      });
    } catch (e) {
      if (seq === version)
        update({
          loading: false,
          error: e instanceof Error ? e.message : "Could not load connections.",
        });
    }
  }
  async function run(id: string, a: CircleAction) {
    if (state.busy) return;
    version++;
    update({ busy: id, error: "", loading: false });
    try {
      await request(a.path, { method: a.method, body: a.body });
    } catch (e) {
      update({ busy: "", error: e instanceof Error ? e.message : "Could not update connection." });
      return;
    }
    update({ busy: "" });
    await refresh();
  }
  return {
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    snapshot: () => state,
    refresh,
    run,
  };
}
