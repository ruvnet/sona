// RuField CSI replay, upstream lines 141 through 230. See dist/lab/NOTICE.txt
#[derive(Debug, Clone, PartialEq)]
pub struct CsiFrame {
    /// Capture time in nanoseconds since the Unix epoch (from the file's
    /// `timestamp` seconds × 1e9).
    pub timestamp_ns: u64,
    /// Real per-subcarrier amplitude values.
    pub amplitudes: Vec<f32>,
}

/// Per-subcarrier empty-room baseline computed by [`CsiReplayAdapter::calibrate`]
/// via streaming Welford statistics over the first K frames.
#[derive(Debug, Clone, PartialEq)]
pub struct Baseline {
    /// Per-subcarrier mean amplitude over the calibration frames.
    pub mean: Vec<f32>,
    /// Per-subcarrier variance over the calibration frames.
    pub variance: Vec<f32>,
    /// Number of frames the baseline was computed from.
    pub frames: usize,
}

impl Baseline {
    /// Mean of the per-subcarrier means — the overall amplitude scale of the
    /// empty room, used to normalize the motion proxy.
    fn mean_scale(&self) -> f32 {
        if self.mean.is_empty() {
            return 1.0;
        }
        let sum: f32 = self.mean.iter().sum();
        let scale = sum / self.mean.len() as f32;
        if scale.abs() < f32::EPSILON {
            1.0
        } else {
            scale
        }
    }
}

/// Compute a per-subcarrier baseline (Welford) over the first `k` frames.
fn compute_baseline(frames: &[CsiFrame], k: usize) -> Baseline {
    let take = k.min(frames.len());
    let width = frames.first().map_or(0, |f| f.amplitudes.len());
    let mut mean = vec![0.0f32; width];
    let mut m2 = vec![0.0f32; width];
    let mut count = 0u32;

    for frame in frames.iter().take(take) {
        count += 1;
        for (i, &x) in frame.amplitudes.iter().enumerate().take(width) {
            let delta = x - mean[i];
            mean[i] += delta / count as f32;
            let delta2 = x - mean[i];
            m2[i] += delta * delta2;
        }
    }

    let variance = if count > 1 {
        m2.iter().map(|&v| v / (count - 1) as f32).collect()
    } else {
        vec![0.0f32; width]
    };

    Baseline {
        mean,
        variance,
        frames: take,
    }
}

/// The normalized motion proxy for a frame: the mean absolute deviation of the
/// frame's per-subcarrier amplitude from the calibrated baseline mean, divided
/// by the baseline's overall amplitude scale, clamped to `0.0..=1.0`.
///
/// This is the standard "CSI amplitude variance signals motion" heuristic. It is
/// **a physically-grounded proxy, not a validated-accuracy classifier.**
fn motion_proxy(frame: &CsiFrame, baseline: &Baseline) -> f32 {
    if baseline.mean.is_empty() {
        return 0.0;
    }
    let width = frame.amplitudes.len().min(baseline.mean.len());
    if width == 0 {
        return 0.0;
    }
    let mut acc = 0.0f32;
    for i in 0..width {
        acc += (frame.amplitudes[i] - baseline.mean[i]).abs();
    }
    let mad = acc / width as f32;
    (mad / baseline.mean_scale()).clamp(0.0, 1.0)
}
#[no_mangle]
pub extern "C" fn reserve(n:usize)->*mut f32 {
    Box::into_raw(vec![0.0f32;n].into_boxed_slice()) as *mut f32
}
// A fresh WASM instance owns each bounded replay buffer.
#[no_mangle]
pub unsafe extern "C" fn replay(p:*mut f32,n:usize,width:usize,k:usize) {
    let data=std::slice::from_raw_parts_mut(p,n*width);
    let frames:Vec<_>=data.chunks_exact(width).map(|a|CsiFrame{timestamp_ns:0,amplitudes:a.to_vec()}).collect();
    let b=compute_baseline(&frames,k);
    for (i,f) in frames.iter().enumerate(){ data[i]=motion_proxy(f,&b) }
}
