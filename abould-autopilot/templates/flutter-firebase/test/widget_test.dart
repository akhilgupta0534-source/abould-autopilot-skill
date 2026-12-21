import 'package:flutter_test/flutter_test.dart';
import 'package:app_scaffold/main.dart';

void main() {
  testWidgets('App smoke test', (WidgetTester tester) async {
    await tester.pumpWidget(const AutopilotApp());
    expect(find.text('Abould Autopilot Flutter Scaffold (E0)'), findsOneWidget);
  });
}
