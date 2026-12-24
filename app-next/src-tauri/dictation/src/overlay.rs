//! Where a press on the hold overlay's card lands, and what a corner drag makes of its size. Pure,
//! so the rules are tested off a Mac; `src/mac.rs` hears the mouse and `src/dictation.rs` moves the
//! window.

/// The card on screen, in global points from the top left of the main display.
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

/// A press on the card and the moves after it: a move, or a resize from a left or right corner.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Drag {
    Move,
    /// `side` is -1 for a left corner and 1 for a right one, so moving away from the card grows it.
    Resize {
        side: f64,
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
    let edge = y - card.y < CORNER || card.y + card.height - y < CORNER;
    Some(match (edge, left, right) {
        (true, true, _) => Drag::Resize { side: -1.0 },
        (true, _, true) => Drag::Resize { side: 1.0 },
        _ => Drag::Move,
    })
}

/// The zoom after a corner moved `dx` points: the card grows about its centre, so its width changes
/// by twice the move, and the zoom by the same ratio, held between the smallest and largest.
pub fn zoom_after(zoom: f64, card_width: f64, side: f64, dx: f64) -> f64 {
    let width = card_width.max(1.0);
    (zoom * (width + 2.0 * side * dx) / width).clamp(MIN_ZOOM, MAX_ZOOM)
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
            Some(Drag::Resize { side: -1.0 })
        );
        assert_eq!(drag_at(CARD, 296.0, 54.0), Some(Drag::Resize { side: 1.0 }));
    }

    #[test]
    fn a_corner_moved_outward_grows_the_card_and_inward_shrinks_it() {
        // A right corner 50 pt out: a 200 pt card is 300 pt, so the zoom is half as much again.
        assert!((zoom_after(0.4, 200.0, 1.0, 50.0) - 0.6).abs() < 1e-9);
        // The same move on a left corner shrinks it.
        assert!((zoom_after(0.4, 200.0, -1.0, 50.0) - 0.2_f64.max(MIN_ZOOM)).abs() < 1e-9);
        assert_eq!(zoom_after(0.9, 200.0, 1.0, 500.0), MAX_ZOOM);
    }
}
