package dev.hermesgots;

import android.os.Bundle;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The system splash (AppTheme.NoActionBarLaunch): the Face mark, then the app's own theme.
        SplashScreen.installSplashScreen(this);
        registerPlugin(ShareTargetPlugin.class);
        registerPlugin(OpenImagePlugin.class);
        registerPlugin(NotificationSettingsPlugin.class);
        registerPlugin(ToastPlugin.class);
        registerPlugin(ClipboardPlugin.class);
        registerPlugin(BubblePlugin.class);
        registerPlugin(LocalSttPlugin.class);
        registerPlugin(TrayPlugin.class);
        registerPlugin(HomeShortcutPlugin.class);
        registerPlugin(CanvasWidgetPlugin.class);
        registerPlugin(PredictiveBackPlugin.class);
        registerPlugin(SaveFilePlugin.class);
        super.onCreate(savedInstanceState);
    }
}
