class ApiClient {
  final String baseUrl;
  const ApiClient({this.baseUrl = const String.fromEnvironment('API_BASE_URL', defaultValue: 'http://10.0.2.2:5001')});
}
