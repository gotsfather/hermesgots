package dev.hermesgots

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.os.Build
import android.os.SystemClock
import android.view.View
import kotlin.math.min

/**
 * The Bubble's local-transcription wait, drawn as the app's `working` thinking orb in a neutral
 * grey. It ticks only while it is shown and attached, and holds its frame when the phone disables
 * animators.
 */
internal class WorkingOrbView(context: Context) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = COLOUR }
    private var running = false
    private var started = SystemClock.elapsedRealtime()

    private val tick = object : Runnable {
        override fun run() {
            invalidate()
            if (running && isAttachedToWindow && isShown && moving()) postDelayed(this, FRAME_MS)
        }
    }

    init {
        contentDescription = "Transcribing"
        importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
    }

    fun spin(on: Boolean) {
        running = on
        started = SystemClock.elapsedRealtime()
        removeCallbacks(tick)
        invalidate()
        if (on && isAttachedToWindow && isShown && moving()) postDelayed(tick, FRAME_MS)
    }

    private fun moving(): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) return ValueAnimator.areAnimatorsEnabled()
        return true
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        if (running && isShown && moving()) postDelayed(tick, FRAME_MS)
    }

    override fun onVisibilityAggregated(isVisible: Boolean) {
        super.onVisibilityAggregated(isVisible)
        removeCallbacks(tick)
        if (isVisible && running && isAttachedToWindow && moving()) postDelayed(tick, FRAME_MS)
    }

    override fun onDetachedFromWindow() {
        removeCallbacks(tick)
        super.onDetachedFromWindow()
    }

    override fun onDraw(canvas: Canvas) {
        val size = min(width, height).toFloat()
        if (size <= 0f) return
        val elapsed = SystemClock.elapsedRealtime() - started
        for (dot in WorkingOrb.dots(size, elapsed)) {
            paint.alpha = (dot.a * 255f).toInt().coerceIn(0, 255)
            canvas.drawCircle(dot.x, dot.y, dot.r, paint)
        }
    }

    private companion object {
        const val FRAME_MS = 33L
        /** The neutral clock grey the Bubble uses for everything that is not the bot. */
        const val COLOUR = 0xFFD7D7D7.toInt()
    }
}
