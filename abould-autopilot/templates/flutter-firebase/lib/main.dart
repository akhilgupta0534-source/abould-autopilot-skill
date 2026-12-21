import 'package:flutter/material.dart';
import 'theme/tokens.dart';

void main() {
  runApp(const AutopilotApp());
}

class AutopilotApp extends StatelessWidget {
  const AutopilotApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Abould App',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: AppTokens.primary),
        useMaterial3: true,
      ),
      home: const Scaffold(
        body: Center(child: Text('Abould Autopilot Flutter Scaffold (E0)')),
      ),
    );
  }
}
