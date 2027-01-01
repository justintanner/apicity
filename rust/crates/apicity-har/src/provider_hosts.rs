//! The hosts of each provider: those of its API, and the storage its answers
//! point to. A provider's own subdomains match too, never a part of a name.

use url::Url;

/// Every provider, in the order an unnamed exchange is looked up in.
const PROVIDER_HOSTS: [(&str, &[&str]); 37] = [
    ("alibaba", &["aliyuncs.com", "dashscope.aliyuncs.com"]),
    ("anthropic", &["api.anthropic.com"]),
    ("b2", &["backblazeb2.com", "s3.us-west-004.backblazeb2.com"]),
    (
        "binance",
        &[
            "api.binance.com",
            "dapi.binance.com",
            "data-api.binance.vision",
            "eapi.binance.com",
            "fapi.binance.com",
        ],
    ),
    ("dolthub", &["www.dolthub.com"]),
    ("dropbox", &["api.dropboxapi.com", "content.dropboxapi.com"]),
    ("elevenlabs", &["api.elevenlabs.io"]),
    ("endless", &["api.endless.app"]),
    (
        "fal",
        &["api.fal.ai", "fal.media", "fal.run", "rest.fal.ai"],
    ),
    ("fireworks", &["api.fireworks.ai"]),
    (
        "free-media-upload",
        &[
            "catbox.moe",
            "filebin.net",
            "litterbox.catbox.moe",
            "temp.sh",
            "tmpfile.link",
            "tmpfiles.org",
            "uguu.se",
            "upload.gofile.io",
        ],
    ),
    (
        "google",
        &[
            "aiplatform.googleapis.com",
            "aiplatform.us.rep.googleapis.com",
            "aiplatform.eu.rep.googleapis.com",
            "cloudcode-pa.googleapis.com",
        ],
    ),
    ("googleflow", &["api.useapi.net"]),
    ("kie", &["api.kie.ai", "kieai.redpandaai.co"]),
    ("kimicoding", &["api.kimi.com"]),
    ("machgen", &["api.machgen.ai"]),
    ("meta", &["graph.instagram.com"]),
    ("omkar", &["tiktok-scraper.omkar.cloud"]),
    ("openai", &["api.openai.com", "chatgpt.com"]),
    ("openf1", &["api.openf1.org"]),
    ("openligadb", &["api.openligadb.de"]),
    (
        "polymarket",
        &[
            "clob.polymarket.com",
            "data-api.polymarket.com",
            "gamma-api.polymarket.com",
        ],
    ),
    ("quo", &["api.quo.com"]),
    ("s3", &["amazonaws.com", "s3.us-east-1.amazonaws.com"]),
    (
        "simplefunctions",
        &["data.simplefunctions.dev", "simplefunctions.dev"],
    ),
    ("telegram", &["api.telegram.org"]),
    ("thesportsdb", &["www.thesportsdb.com"]),
    ("tiktok-creative-center", &["ads.tiktok.com"]),
    ("wavespeed", &["api.wavespeed.ai"]),
    ("nunchux", &["api.nunchux.com"]),
    ("agnes", &["apihub.agnes-ai.com"]),
    ("bach", &["api-gen-na.bach.art"]),
    ("firecrawl", &["api.firecrawl.dev"]),
    ("x", &["api.x.com"]),
    ("xai", &["api.x.ai", "management-api.x.ai"]),
    ("youtube", &["www.googleapis.com", "www.youtube.com"]),
    ("zaicoding", &["api.z.ai"]),
];

fn hosts_of(provider: &str) -> &'static [&'static str] {
    let known = PROVIDER_HOSTS.iter().find(|(name, _)| *name == provider);
    known.map_or(&[], |(_, hosts)| hosts)
}

fn is_under(host: &str, domain: &str) -> bool {
    host.strip_suffix(domain)
        .is_some_and(|rest| rest.is_empty() || rest.ends_with('.'))
}

/// Whether the URL is one of a provider's, or nothing when it is no URL.
pub fn is_provider_url(url: &str, providers: &[&str]) -> Option<bool> {
    let url = Url::parse(url).ok()?;
    let host = url.host_str().unwrap_or_default();
    let is_theirs = |provider: &&str| {
        hosts_of(provider)
            .iter()
            .any(|domain| is_under(host, domain))
    };
    Some(providers.iter().any(is_theirs))
}

/// The provider a URL belongs to, by its host; empty for none.
pub fn provider_of_url(url: &str) -> &'static str {
    let Ok(url) = Url::parse(url) else {
        return "";
    };
    let host = url.host_str().unwrap_or_default();
    let owner = PROVIDER_HOSTS
        .iter()
        .find(|(_, hosts)| hosts.iter().any(|domain| is_under(host, domain)));
    owner.map_or("", |(provider, _)| provider)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_host_matches_whole_labels() {
        assert_eq!(provider_of_url("https://api.openai.com/v1"), "openai");
        assert_eq!(provider_of_url("https://v3b.fal.media/x"), "fal");
        assert_eq!(provider_of_url("https://notfal.media/x"), "");
        assert_eq!(provider_of_url("fal.media"), "");
    }

    #[test]
    fn only_the_named_providers_count() {
        let is_kie = |url: &str| is_provider_url(url, &["kie", "nobody"]);
        assert_eq!(is_kie("https://api.kie.ai/x"), Some(true));
        assert_eq!(is_kie("https://api.x.ai/x"), Some(false));
        assert_eq!(is_kie("api.kie.ai"), None);
    }
}
