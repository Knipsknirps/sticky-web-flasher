import { approvedAsset } from "./firmware.js";

const ONLINE_MS = 10000;
const JOB_MS = 120000;
const LOG_LIMIT = 8192;

export class Bridge {
  constructor() {
    this.session = null;
    this.job = null;
    this.log = "";
  }

  online(now) {
    return !!this.session && now - this.session.at < ONLINE_MS && this.session.connected;
  }

  expire(now) {
    if (this.job?.state === "pending" && this.job.expiresAt <= now) this.job.state = "expired";
    if (this.job?.state === "running" && !this.online(now)) this.job.state = "failed";
    if (this.job?.state === "pending" && !this.online(now)) this.job.state = "expired";
    if (!this.online(now)) this.log = "";
  }

  async fetch(request) {
    const now = Date.now();
    this.expire(now);
    const data = await request.json();
    const reply = (result, status = 200) => Response.json(result, { status });
    if (data.type === "heartbeat") {
      if (typeof data.session !== "string" || !/^[a-f0-9-]{36}$/.test(data.session)) return reply({ error: "Invalid session" }, 400);
      if (this.session && this.session.id !== data.session && now - this.session.at < ONLINE_MS) return reply({ error: "Another browser session is active" }, 409);
      if (this.session && this.session.id !== data.session) {
        this.log = "";
        if (this.job?.state === "pending") this.job.state = "expired";
      }
      if (!data.connected && this.job?.state === "pending") this.job.state = "expired";
      if (!data.share || !data.connected) this.log = "";
      else if (typeof data.text === "string") this.log = (this.log + data.text.slice(0, LOG_LIMIT)).slice(-LOG_LIMIT);
      this.session = { id: data.session, at: now, connected: data.connected === true, sharing: data.share === true };
      return reply({ job: this.job?.session === data.session && this.job.state === "pending" ? this.job : null });
    }
    if (data.type === "finish") {
      if (!this.job || this.job.id !== data.id || this.job.session !== data.session || !["pending", "running"].includes(this.job.state)) return reply({ error: "Job unavailable or expired" }, 409);
      if (!["completed", "failed", "rejected"].includes(data.state)) return reply({ error: "Invalid job result" }, 400);
      if (this.job.state === "pending" && data.state !== "rejected") return reply({ error: "Job has not started" }, 409);
      this.job.state = data.state;
      this.job.message = String(data.message || "").slice(0, 512);
      return reply({ ok: true });
    }
    if (data.type === "start") {
      if (!this.online(now) || !this.job || this.job.id !== data.id || this.job.session !== data.session || this.job.state !== "pending") return reply({ error: "Job unavailable or expired" }, 409);
      this.job.state = "running";
      return reply({ asset: this.job.asset });
    }
    if (data.type === "status") return reply({ online: this.online(now), serialSharing: this.online(now) && this.session.sharing });
    if (data.type === "serial") {
      if (!this.online(now) || !this.session.sharing) return reply({ error: "Serial output is not shared" }, 409);
      return reply({ text: this.log });
    }
    if (data.type === "flash") {
      if (!this.online(now)) return reply({ error: "No connected device session" }, 409);
      if (["pending", "running"].includes(this.job?.state)) return reply({ error: "A request is already pending" }, 409);
      if (!approvedAsset(data.asset)) return reply({ error: "Firmware has not been approved" }, 400);
      this.job = { id: crypto.randomUUID(), session: this.session.id, asset: data.asset, state: "pending", expiresAt: now + JOB_MS };
      return reply({ id: this.job.id, state: this.job.state, expiresAt: this.job.expiresAt });
    }
    if (data.type === "job") {
      if (!this.job || this.job.id !== data.id) return reply({ error: "Job not found" }, 404);
      return reply({ id: this.job.id, state: this.job.state, message: this.job.message || "" });
    }
    return reply({ error: "Unknown operation" }, 400);
  }
}
