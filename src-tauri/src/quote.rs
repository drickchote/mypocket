//! USD→BRL exchange rate fetched by Rust (the webview never accesses the internet directly).
//! Main source: AwesomeAPI (no key). Fallback: Frankfurter.

use serde::Serialize;
use std::time::Duration;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Quote {
    /// How many reais 1 dollar is worth.
    pub value: f64,
    pub source: String,
}

struct Provider {
    name: &'static str,
    url: &'static str,
    parse: fn(&serde_json::Value) -> Option<f64>,
}

const PROVIDERS: &[Provider] = &[
    Provider {
        name: "AwesomeAPI",
        url: "https://economia.awesomeapi.com.br/json/last/USD-BRL",
        parse: parse_awesome,
    },
    Provider {
        name: "Frankfurter",
        url: "https://api.frankfurter.dev/v1/latest?base=USD&symbols=BRL",
        parse: parse_frankfurter,
    },
    Provider {
        name: "Frankfurter",
        url: "https://api.frankfurter.app/latest?from=USD&to=BRL",
        parse: parse_frankfurter,
    },
];

/// `{"USDBRL": {"bid": "5.4321", ...}}`
pub fn parse_awesome(json: &serde_json::Value) -> Option<f64> {
    let bid = &json.get("USDBRL")?.get("bid")?;
    let value = match bid {
        serde_json::Value::String(s) => s.trim().parse().ok()?,
        other => other.as_f64()?,
    };
    valid(value)
}

/// `{"rates": {"BRL": 5.43}}`
pub fn parse_frankfurter(json: &serde_json::Value) -> Option<f64> {
    valid(json.get("rates")?.get("BRL")?.as_f64()?)
}

fn valid(value: f64) -> Option<f64> {
    (value.is_finite() && value > 0.5 && value < 100.0).then_some(value)
}

/// Tries each source in order and returns the first valid rate.
pub async fn fetch_usd_brl() -> Result<Quote, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .user_agent("MyPocket/0.1")
        .build()
        .map_err(|e| e.to_string())?;
    let mut errors = Vec::new();
    for p in PROVIDERS {
        let result = async {
            let resp = client.get(p.url).send().await.map_err(|e| e.to_string())?;
            let resp = resp.error_for_status().map_err(|e| e.to_string())?;
            let json: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
            (p.parse)(&json).ok_or_else(|| "response without a valid rate".to_string())
        }
        .await;
        match result {
            Ok(value) => return Ok(Quote { value, source: p.name.to_string() }),
            Err(e) => errors.push(format!("{}: {e}", p.name)),
        }
    }
    Err(format!("Could not fetch the exchange rate ({})", errors.join("; ")))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn awesome_api() {
        let j = json!({"USDBRL": {"code": "USD", "codein": "BRL", "bid": "5.4321"}});
        assert_eq!(parse_awesome(&j), Some(5.4321));
        assert_eq!(parse_awesome(&json!({"status": 404})), None);
        assert_eq!(parse_awesome(&json!({"USDBRL": {"bid": "abc"}})), None);
    }

    #[test]
    fn frankfurter() {
        let j = json!({"amount": 1.0, "base": "USD", "rates": {"BRL": 5.43}});
        assert_eq!(parse_frankfurter(&j), Some(5.43));
        assert_eq!(parse_frankfurter(&json!({"rates": {}})), None);
    }

    #[test]
    fn rejects_absurd_values() {
        assert_eq!(parse_frankfurter(&json!({"rates": {"BRL": 0.0}})), None);
        assert_eq!(parse_frankfurter(&json!({"rates": {"BRL": 540.0}})), None);
    }
}
