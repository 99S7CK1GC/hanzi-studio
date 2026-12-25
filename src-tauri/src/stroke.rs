use serde::Serialize;

const RESAMPLE_POINTS: usize = 16;
const MIN_PATH_LEN: f64 = 25.0;
const MAX_ACCEPTED_MEAN_DIST: f64 = 190.0;

#[derive(Debug, Clone, Serialize)]
pub struct StrokeResult {
    pub accepted: bool,
    pub score: u8,
    pub feedback: String,
}

fn dist(a: [f64; 2], b: [f64; 2]) -> f64 {
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    (dx * dx + dy * dy).sqrt()
}

fn path_length(points: &[[f64; 2]]) -> f64 {
    points.windows(2).map(|w| dist(w[0], w[1])).sum()
}

/// Resamples a polyline into `n` evenly spaced points along its arc length.
pub fn resample(points: &[[f64; 2]], n: usize) -> Vec<[f64; 2]> {
    if points.is_empty() || n == 0 {
        return Vec::new();
    }
    if points.len() == 1 || n == 1 {
        return vec![points[0]; n];
    }

    let total = path_length(points);
    if total < 1e-6 {
        return vec![points[0]; n];
    }

    let step = total / ((n - 1) as f64);
    let mut result = Vec::with_capacity(n);
    result.push(points[0]);

    let mut accumulated = 0.0;
    let mut prev = points[0];
    let mut idx = 1;

    while idx < points.len() && result.len() < n {
        let curr = points[idx];
        let seg = dist(prev, curr);
        if accumulated + seg >= step {
            let t = (step - accumulated) / seg.max(1e-9);
            let nx = prev[0] + t * (curr[0] - prev[0]);
            let ny = prev[1] + t * (curr[1] - prev[1]);
            let np = [nx, ny];
            result.push(np);
            prev = np;
            accumulated = 0.0;
        } else {
            accumulated += seg;
            prev = curr;
            idx += 1;
        }
    }

    while result.len() < n {
        result.push(*points.last().unwrap());
    }
    result
}

/// Evaluates a user-drawn stroke against a reference stroke in `0..1000` space.
pub fn evaluate_stroke(target: &[[f64; 2]], drawn: &[[f64; 2]]) -> StrokeResult {
    if target.len() < 2 {
        return StrokeResult {
            accepted: false,
            score: 0,
            feedback: "Reference stroke is invalid.".into(),
        };
    }

    if drawn.len() < 2 || path_length(drawn) < MIN_PATH_LEN {
        return StrokeResult {
            accepted: false,
            score: 0,
            feedback: "Stroke too short — draw the full stroke.".into(),
        };
    }

    // Check overall start-to-end direction alignment
    let t_dir = [
        target.last().unwrap()[0] - target[0][0],
        target.last().unwrap()[1] - target[0][1],
    ];
    let d_dir = [
        drawn.last().unwrap()[0] - drawn[0][0],
        drawn.last().unwrap()[1] - drawn[0][1],
    ];
    let t_mag = (t_dir[0] * t_dir[0] + t_dir[1] * t_dir[1]).sqrt();
    let d_mag = (d_dir[0] * d_dir[0] + d_dir[1] * d_dir[1]).sqrt();

    if t_mag > 1.0 && d_mag > 1.0 {
        let dot = (t_dir[0] * d_dir[0] + t_dir[1] * d_dir[1]) / (t_mag * d_mag);
        if dot < 0.2 {
            return StrokeResult {
                accepted: false,
                score: 15,
                feedback: "Wrong stroke direction — follow the guide from start to end.".into(),
            };
        }
    }

    let rt = resample(target, RESAMPLE_POINTS);
    let rd = resample(drawn, RESAMPLE_POINTS);

    let mean_dist: f64 = rt
        .iter()
        .zip(rd.iter())
        .map(|(a, b)| dist(*a, *b))
        .sum::<f64>()
        / (RESAMPLE_POINTS as f64);

    let raw_score = (100.0 - (mean_dist / MAX_ACCEPTED_MEAN_DIST) * 40.0).clamp(0.0, 100.0);
    let score = raw_score.round() as u8;
    let accepted = score >= 60;

    let feedback = if score >= 88 {
        "Clean stroke!".into()
    } else if accepted {
        "Accepted — keep practicing smooth placement.".into()
    } else {
        "Too far from the guide — trace closer to the template.".into()
    };

    StrokeResult {
        accepted,
        score,
        feedback,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exact_stroke_scores_100() {
        let target = vec![[140.0, 500.0], [860.0, 500.0]];
        let drawn = vec![[140.0, 500.0], [500.0, 500.0], [860.0, 500.0]];
        let res = evaluate_stroke(&target, &drawn);
        assert!(res.accepted);
        assert_eq!(res.score, 100);
    }

    #[test]
    fn reversed_stroke_rejected_for_direction() {
        let target = vec![[140.0, 500.0], [860.0, 500.0]];
        let drawn = vec![[860.0, 500.0], [140.0, 500.0]];
        let res = evaluate_stroke(&target, &drawn);
        assert!(!res.accepted);
        assert!(res.feedback.contains("direction"));
    }

    #[test]
    fn tiny_tap_rejected() {
        let target = vec![[140.0, 500.0], [860.0, 500.0]];
        let drawn = vec![[140.0, 500.0], [145.0, 502.0]];
        let res = evaluate_stroke(&target, &drawn);
        assert!(!res.accepted);
        assert_eq!(res.score, 0);
    }
}
