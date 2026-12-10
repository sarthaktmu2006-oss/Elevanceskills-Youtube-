const SOUTH_STATES = new Set(["tamil nadu", "kerala", "karnataka", "andhra pradesh", "telangana"]);

export const resolveIpLocationForIp = async (ip) => {
  const template = process.env.IP_GEOLOCATION_URL?.trim();
  if (!template || !template.includes("{ip}")) throw new Error("IP_GEOLOCATION_URL is not configured");
  const url = new URL(template.replaceAll("{ip}", encodeURIComponent(ip || "")));
  if (url.protocol !== "https:") throw new Error("IP geolocation endpoint must use HTTPS");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const headers = { Accept: "application/json" };
    if (process.env.IP_GEOLOCATION_API_KEY) headers.Authorization = `Bearer ${process.env.IP_GEOLOCATION_API_KEY}`;
    const response = await fetch(url, { headers, signal: controller.signal });
    if (!response.ok) throw new Error(`IP geolocation provider returned ${response.status}`);
    const data = await response.json();
    const state = String(data.region || data.region_name || data.state || data.regionName || "").trim();
    const city = String(data.city || data.locality || "").trim();
    if (!state) throw new Error("IP geolocation provider did not return a state");
    return { state, city };
  } finally {
    clearTimeout(timer);
  }
};

export const otpChannelForState = (state) => SOUTH_STATES.has(String(state || "").trim().toLowerCase()) ? "email" : "mobile";
