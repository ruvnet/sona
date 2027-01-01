// One instance per preview. All buffers allocated by reserve belong to that instance.
#[no_mangle]
pub extern "C" fn reserve(words: usize) -> *mut u32 {
    Box::into_raw(vec![0u32; words].into_boxed_slice()) as *mut u32
}

#[no_mangle]
pub unsafe extern "C" fn cast(
    src: *const u16,
    pixels: *mut u32,
    ids: *mut u32,
    depth: *mut f32,
    stage: *mut u32,
    palette: *const u32,
    basis: *const f32,
    n: usize,
    w: usize,
    h: usize,
    d: usize,
    mode: u32,
    level: u32,
    label: u32,
    clip: usize,
    step: f32,
) {
    let len = w * h * d;
    let a = std::slice::from_raw_parts(src, len);
    let out = std::slice::from_raw_parts_mut(pixels, n * n);
    let pick = std::slice::from_raw_parts_mut(ids, n * n);
    let depths = std::slice::from_raw_parts_mut(depth, n * n);
    let image = std::slice::from_raw_parts_mut(stage, n * n);
    let colors = std::slice::from_raw_parts(palette, 256);
    let m = std::slice::from_raw_parts(basis, 12);
    let (dx, dy, dz) = (m[6], m[7], m[8]);
    let at = |x: usize, y: usize, z: usize| x + w * (y + h * z);
    let field = |i: usize| -> f32 {
        let v = a[i] as u32;
        if mode == 2 {
            if v >> 8 != 0 && (label == 0 || v >> 8 == label) {
                1.0
            } else {
                0.0
            }
        } else {
            (v & 255) as f32 / 255.
        }
    };
    for row in 0..n {
        let b = (n as f32 - 1.) * 0.5 - row as f32;
        for col in 0..n {
            let f = col as f32 - (n as f32 - 1.) * 0.5;
            let ix = row * n + col;
            out[ix] = 0xff100804;
            pick[ix] = 0;
            let (x, y, z) = (
                m[9] + m[0] * f + m[3] * b,
                m[10] + m[1] * f + m[4] * b,
                m[11] + m[2] * f + m[5] * b,
            );
            let mut enter = -1000000f32;
            let mut exit = 1000000f32;
            for (p, s, max) in [(x, dx, w), (y, dy, clip), (z, dz, d)] {
                if s.abs() < 0.0000001 {
                    if p < 0. || p >= max as f32 {
                        exit = -2000000.
                    }
                } else {
                    let lo = -p / s;
                    let hi = (max as f32 - p) / s;
                    enter = enter.max(lo.min(hi));
                    exit = exit.min(lo.max(hi));
                }
            }
            if exit <= enter {
                continue;
            }
            let mut t = enter + 0.001;
            let mut peak = 0;
            let mut hit = 0;
            let mut dist = 0.;
            while t < exit {
                let (u, v, k) = (
                    (x + t * dx) as usize,
                    (y + t * dy) as usize,
                    (z + t * dz) as usize,
                );
                if u < w && v < clip && k < d {
                    let j = at(u, v, k);
                    let value = a[j] as u32;
                    let q = value & 255;
                    if if mode == 2 {
                        value >> 8 != 0 && (label == 0 || value >> 8 == label)
                    } else {
                        q >= level && q > peak
                    } {
                        hit = j;
                        peak = q.max(1);
                        dist = t;
                        if mode != 1 || q == 255 {
                            break;
                        }
                    }
                }
                t += step;
            }
            if peak == 0 {
                continue;
            }
            pick[ix] = (hit + 1) as u32;
            depths[ix] = dist;
            if mode == 1 {
                out[ix] = 0xff000000 | peak * 0x010101;
                continue;
            }
            let (i, j, k) = (hit % w, (hit / w) % h, hit / (w * h));
            let (mut gx, mut gy, mut gz) = (0., 0., 0.);
            for r in 1..=2 {
                gx += field(at(i.saturating_sub(r), j, k)) - field(at((i + r).min(w - 1), j, k));
                gy += field(at(i, j.saturating_sub(r), k))
                    - if j + r >= clip {
                        0.
                    } else {
                        field(at(i, j + r, k))
                    };
                gz += field(at(i, j, k.saturating_sub(r))) - field(at(i, j, (k + r).min(d - 1)));
            }
            let inv = 1. / (gx * gx + gy * gy + gz * gz + 0.00001f32).sqrt();
            let normal = |l: usize| {
                (gx * m[l] + gy * m[l + 1] + gz * m[l + 2]) * inv
                    / (m[l] * m[l] + m[l + 1] * m[l + 1] + m[l + 2] * m[l + 2]).sqrt()
            };
            let face = (-normal(6)).clamp(0., 1.);
            let light = (0.70 * face + 0.46 * normal(3) - 0.35 * normal(0)).max(0.);
            let ao = (1. - dist * 0.002).clamp(0.55, 1.1);
            let shade = (0.19 + 0.72 * light) * ao;
            // The cut face shows intensity rather than artificial surface light.
            if mode == 0 && j + 1 == clip && clip < h {
                out[ix] = 0xff000000 | peak * 0x010101;
                continue;
            }
            let tint = if mode == 2 {
                colors[(a[hit] >> 8) as usize]
            } else {
                0xffebedfd
            };
            let rim = 28. * (1. - face) * (1. - face);
            let c = |shift: u32| {
                (((tint >> shift & 255) as f32 * shade + rim).min(255.) as u32) << shift
            };
            out[ix] = 0xff000000 | c(0) | c(8) | c(16);
        }
    }

    // Depth shading only affects presentation, never IDs or maximum projections.
    if mode == 1 || step > 1.0 {
        return;
    }
    image.copy_from_slice(out);
    for row in 1..n - 1 {
        for col in 1..n - 1 {
            let i = row * n + col;
            if pick[i] == 0 {
                continue;
            }
            let depth = depths[i];
            let mut shade = 0.;
            for r in [4, 9, 17] {
                if row < r || col < r || row + r >= n || col + r >= n {
                    continue;
                }
                let k = r * n;
                for j in [
                    i + r,
                    i - r,
                    i + k,
                    i - k,
                    i + k + r,
                    i + k - r,
                    i - k + r,
                    i - k - r,
                ] {
                    if pick[j] > 0 {
                        let delta = depth - depths[j];
                        if delta > 0. && delta < 32. {
                            shade += (delta / (r as f32)).min(1.)
                        }
                    }
                }
            }
            let factor = 1. - shade * 0.038;
            let mut rgb = [0.; 3];
            let mut count = 0.;
            for j in [
                i,
                i,
                i,
                i - 1,
                i + 1,
                i - n,
                i + n,
                i - n - 1,
                i - n + 1,
                i + n - 1,
                i + n + 1,
            ] {
                if pick[j] == 0 || (depths[j] - depth).abs() > 2.25 {
                    continue;
                }
                if mode == 2 && a[(pick[j] - 1) as usize] >> 8 != a[(pick[i] - 1) as usize] >> 8 {
                    continue;
                }
                count += 1.;
                for c in 0..3 {
                    rgb[c] += ((image[j] >> (8 * c)) & 255) as f32;
                }
            }
            let mut result = 0xff000000;
            for c in 0..3 {
                result |= ((rgb[c] * factor / count) as u32) << (8 * c)
            }
            out[i] = result;
        }
    }
}
