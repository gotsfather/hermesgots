//! Where a press on the hold overlay's card lands, and what a corner drag makes of its size and
//! place. Pure, so the rules are tested off a Mac; `src/mac.rs` hears the mouse and
//! `src/dictation.rs` moves the window.

/// The card, in global points from the top left of the main display, or in the page's CSS pixels.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Card {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// How far in from a corner of the card a press resizes it rather than moving it.
pub const CORNER: f64 = 14.0;
/// How small and large a corner can make the overlay, as the page's zoom.
pub const MIN_ZOOM: f64 = 0.25;
pub const MAX_ZOOM: f64 = 1.0;

/// A press on the card and the moves after it: a move, or a resize from a corner.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Drag {
    Move,
    /// `side` is -1 for a left corner and 1 for a right one, `rise` -1 for a top corner and 1 for a
    /// bottom one, so moving away from the card, either way, grows it.
    Resize {
        side: f64,
        rise: f64,
    },
}

/// What a press at (`x`, `y`) on `card` is: a resize near a corner, a move elsewhere on it, or
/// nothing off it.
pub fn drag_at(card: Card, x: f64, y: f64) -> Option<Drag> {
    let inside =
        x >= card.x && x <= card.x + card.width && y >= card.y && y <= card.y + card.height;
    if !inside {
        return None;
    }
    let left = x - card.x < CORNER;
    let right = card.x + card.width - x < CORNER;
    let top = y - card.y < CORNER;
    let bottom = card.y + card.height - y < CORNER;
    if !(left || right) || !(top || bottom) {
        return Some(Drag::Move);
    }
    Some(Drag::Resize {
        side: if left { -1.0 } else { 1.0 },
        rise: if top { -1.0 } else { 1.0 },
    })
}

/// The zoom after a corner moved (`dx`, `dy`) points, for a card `width` × `height` on screen. The
/// card grows about its bottom centre, so across, its width changes by twice the move, and up or
/// down, its height by the move; whichever way the corner went further, as a share of the card,
/// sets the new zoom, held between the smallest and largest.
pub fn zoom_after(zoom: f64, width: f64, height: f64, drag: (f64, f64), dx: f64, dy: f64) -> f64 {
    let (side, rise) = drag;
    let across = 2.0 * side * dx / width.max(1.0);
    let up_down = rise * dy / height.max(1.0);
    let grow = if across.abs() >= up_down.abs() {
        across
    } else {
        up_down
    };
    (zoom * (1.0 + grow)).clamp(MIN_ZOOM, MAX_ZOOM)
}

/// Where the window's top left goes for a new zoom so the card's bottom centre stays put. `card` is
/// in the page's CSS pixels; `origin` and `zoom` are the window's when the drag began.
pub fn origin_after(origin: (f64, f64), zoom: f64, card: Card, new_zoom: f64) -> (f64, f64) {
    let (centre, bottom) = (card.x + card.width / 2.0, card.y + card.height);
    let anchor = (origin.0 + centre * zoom, origin.1 + bottom * zoom);
    (anchor.0 - centre * new_zoom, anchor.1 - bottom * new_zoom)
}

#[cfg(test)]
mod tests {
    use super::*;

    const CARD: Card = Card {
        x: 100.0,
        y: 50.0,
        width: 200.0,
        height: 80.0,
    };

    #[test]
    fn a_press_off_the_card_is_the_apps() {
        assert_eq!(drag_at(CARD, 99.0, 60.0), None);
        assert_eq!(drag_at(CARD, 150.0, 131.0), None);
    }

    #[test]
    fn a_press_on_the_card_moves_it_and_a_corner_resizes_it() {
        assert_eq!(drag_at(CARD, 200.0, 90.0), Some(Drag::Move));
        assert_eq!(
            drag_at(CARD, 200.0, 52.0),
            Some(Drag::Move),
            "an edge alone moves"
        );
        assert_eq!(
            drag_at(CARD, 104.0, 126.0),
            Some(Drag::Resize {
                side: -1.0,
                rise: 1.0
            })
        );
        assert_eq!(
            drag_at(CARD, 296.0, 54.0),
            Some(Drag::Resize {
                side: 1.0,
                rise: -1.0
            })
        );
    }

    #[test]
    fn a_corner_moved_outward_grows_the_card_and_inward_shrinks_it() {
        // A right corner 50 pt out: a 200 pt card is 300 pt, so the zoom is half as much again.
        assert!((zoom_after(0.4, 200.0, 80.0, (1.0, 1.0), 50.0, 0.0) - 0.6).abs() < 1e-9);
        // The same move on a left corner shrinks it, as far as the smallest.
        assert_eq!(
            zoom_after(0.4, 200.0, 80.0, (-1.0, 1.0), 50.0, 0.0),
            MIN_ZOOM
        );
        assert_eq!(
            zoom_after(0.9, 200.0, 80.0, (1.0, 1.0), 500.0, 0.0),
            MAX_ZOOM
        );
    }

    #[test]
    fn a_corner_moved_straight_up_or_down_resizes_too() {
        // A top corner 40 pt up on an 80 pt card: half as much again.
        assert!((zoom_after(0.4, 200.0, 80.0, (1.0, -1.0), 0.0, -40.0) - 0.6).abs() < 1e-9);
        // A bottom corner pulled down grows it; pushed up shrinks it.
        assert!(zoom_after(0.4, 200.0, 80.0, (-1.0, 1.0), 0.0, 20.0) > 0.4);
        assert!(zoom_after(0.4, 200.0, 80.0, (-1.0, 1.0), 0.0, -20.0) < 0.4);
    }

    #[test]
    fn a_resize_keeps_the_cards_bottom_centre_where_it_was() {
        // The Dune card, inset 16 px in the 640 x 240 page, as the overlay draws it.
        let card = Card {
            x: 110.0,
            y: 56.0,
            width: 420.0,
            height: 168.0,
        };
        let bottom_centre =
            |origin: (f64, f64), zoom: f64| (origin.0 + 320.0 * zoom, origin.1 + 224.0 * zoom);
        let before = (500.0, 800.0);
        let after = origin_after(before, 0.375, card, 1.0);
        let (a, b) = (bottom_centre(before, 0.375), bottom_centre(after, 1.0));
        assert!((a.0 - b.0).abs() < 1e-9 && (a.1 - b.1).abs() < 1e-9);
    }
}
