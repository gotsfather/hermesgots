//! When holding the dictation key is a take, as a rule apart from the keyboard it listens to.
//!
//! A take starts once the key has been held `START_AFTER` on its own, so a tap of Option or an
//! Option-letter chord never opens the overlay; it ends when the key is let go. Any other key pressed
//! while the key is held makes it a chord: a take already started is cancelled, since the person was
//! typing a character rather than talking.

use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

pub const START_AFTER: Duration = Duration::from_millis(150);

/// The keys a person can hold. Each is a modifier on its own, so holding it types nothing.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub enum Key {
    #[default]
    RightOption,
    RightCommand,
    RightControl,
    Fn,
}

impl Key {
    /// The macOS virtual key code a flags-changed event carries for it.
    pub fn keycode(self) -> i64 {
        match self {
            Key::RightOption => 61,
            Key::RightCommand => 54,
            Key::RightControl => 62,
            Key::Fn => 63,
        }
    }

    /// The flag bit that is set while it is down: the device-dependent bit for a right-hand key, so
    /// the left one held at the same time doesn't read as this one.
    pub fn flag(self) -> u64 {
        match self {
            Key::RightOption => 0x0000_0040,
            Key::RightCommand => 0x0000_0010,
            Key::RightControl => 0x0000_2000,
            Key::Fn => 0x0080_0000,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Event {
    /// The key changed: down or up.
    Key { down: bool },
    /// Any other key went down.
    Other,
    /// Time passed with nothing pressed.
    Tick,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
    Start,
    Stop,
    Cancel,
}

#[derive(Debug, Default)]
pub struct Hold {
    down_at: Option<Instant>,
    chord: bool,
    started: bool,
}

impl Hold {
    pub const fn new() -> Self {
        Self {
            down_at: None,
            chord: false,
            started: false,
        }
    }

    pub fn on(&mut self, event: Event, now: Instant) -> Option<Action> {
        match event {
            Event::Key { down: true } => {
                if self.down_at.is_none() {
                    *self = Hold {
                        down_at: Some(now),
                        ..Hold::new()
                    };
                }
                None
            }
            Event::Key { down: false } => {
                let started = self.started;
                *self = Hold::default();
                started.then_some(Action::Stop)
            }
            Event::Other => {
                self.down_at?;
                self.chord = true;
                if self.started {
                    self.started = false;
                    return Some(Action::Cancel);
                }
                None
            }
            Event::Tick => {
                let at = self.down_at?;
                if !self.started && !self.chord && now.duration_since(at) >= START_AFTER {
                    self.started = true;
                    return Some(Action::Start);
                }
                None
            }
        }
    }

    pub fn held(&self) -> bool {
        self.down_at.is_some()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(ms: u64, base: Instant) -> Instant {
        base + Duration::from_millis(ms)
    }

    #[test]
    fn a_hold_is_a_take_from_press_to_release() {
        let base = Instant::now();
        let mut hold = Hold::default();
        assert_eq!(hold.on(Event::Key { down: true }, base), None);
        assert_eq!(hold.on(Event::Tick, at(100, base)), None);
        assert_eq!(hold.on(Event::Tick, at(160, base)), Some(Action::Start));
        assert_eq!(hold.on(Event::Tick, at(400, base)), None);
        assert_eq!(
            hold.on(Event::Key { down: false }, at(900, base)),
            Some(Action::Stop)
        );
    }

    #[test]
    fn a_tap_is_nothing() {
        let base = Instant::now();
        let mut hold = Hold::default();
        hold.on(Event::Key { down: true }, base);
        assert_eq!(hold.on(Event::Key { down: false }, at(80, base)), None);
        assert_eq!(hold.on(Event::Tick, at(400, base)), None);
    }

    #[test]
    fn a_chord_never_starts_and_cancels_a_take() {
        let base = Instant::now();
        let mut hold = Hold::default();
        hold.on(Event::Key { down: true }, base);
        hold.on(Event::Other, at(50, base));
        assert_eq!(hold.on(Event::Tick, at(300, base)), None);
        assert_eq!(hold.on(Event::Key { down: false }, at(400, base)), None);

        hold.on(Event::Key { down: true }, at(1000, base));
        assert_eq!(hold.on(Event::Tick, at(1200, base)), Some(Action::Start));
        assert_eq!(hold.on(Event::Other, at(1300, base)), Some(Action::Cancel));
        assert_eq!(hold.on(Event::Key { down: false }, at(1400, base)), None);
    }

    #[test]
    fn a_repeated_down_keeps_the_first_press() {
        let base = Instant::now();
        let mut hold = Hold::default();
        hold.on(Event::Key { down: true }, base);
        hold.on(Event::Key { down: true }, at(140, base));
        assert_eq!(hold.on(Event::Tick, at(150, base)), Some(Action::Start));
    }

    #[test]
    fn keys_read_as_settings_spell_them() {
        let key: Key = serde_json::from_str("\"rightOption\"").unwrap();
        assert_eq!(key, Key::RightOption);
        assert_eq!(serde_json::to_string(&Key::Fn).unwrap(), "\"fn\"");
    }
}
