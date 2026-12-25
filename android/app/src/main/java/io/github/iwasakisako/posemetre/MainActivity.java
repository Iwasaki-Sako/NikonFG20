package io.github.iwasakisako.posemetre;

import android.graphics.Color;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // appli toujours sombre : icônes de statut claires, quel que soit le thème du téléphone
        SystemBarStyle sombre = SystemBarStyle.dark(Color.TRANSPARENT);
        EdgeToEdge.enable(this, sombre, sombre);
    }
}
