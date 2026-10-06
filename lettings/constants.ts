export const BASE_URL = "https://app.inspectrealestate.com.au";
export const CONNECT_HOST = "connect.reapit.com.au";
export const LOGIN_PATH = "/Identity/Account/LogIn";
export const LANDING_PATH = "/RegisterOnline/Rentals/Default.aspx";

// .AspNet.ApplicationCookie lives 42 days
export const AUTH_TTL = 1000 * 3600 * 24 * 40;
export const MAX_LOGIN_STEPS = 20;
export const MAX_REDIRECTS = 5;

export const COMMON_HEADERS = {
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Safari/537.36",
    "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "accept-language": "en-GB,en-US;q=0.9,en;q=0.8"
}
