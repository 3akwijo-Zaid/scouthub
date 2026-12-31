import 'dart:convert';
import 'dart:typed_data';

import '../../core/api_client.dart';
import '../../core/models.dart';

/// Mirrors of the report and copilot endpoints (com.scouthub.copilot.dto).

class ReportSummary {
  const ReportSummary({required this.id, required this.title, this.playerId, required this.chunks, required this.createdAt, this.authorEmail, this.updatedAt});

  factory ReportSummary.fromJson(Json j) => ReportSummary(
    id: (j['id'] as num).toInt(),
    title: j['title'] as String,
    playerId: (j['playerId'] as num?)?.toInt(),
    chunks: (j['chunks'] as num?)?.toInt() ?? 0,
    createdAt: DateTime.tryParse(j['createdAt'] as String? ?? '') ?? DateTime.now(),
    authorEmail: j['authorEmail'] as String?,
    updatedAt: j['updatedAt'] == null ? null : DateTime.tryParse(j['updatedAt'] as String),
  );

  final int id;
  final String title;
  final int? playerId;
  final int chunks;
  final DateTime createdAt;
  final String? authorEmail;
  final DateTime? updatedAt;
}

class ReportDetail {
  const ReportDetail({required this.id, required this.title, required this.body, this.playerId, required this.chunks, required this.createdAt, this.authorEmail, this.updatedAt});

  factory ReportDetail.fromJson(Json j) => ReportDetail(
    id: (j['id'] as num).toInt(),
    title: j['title'] as String,
    body: j['body'] as String? ?? '',
    playerId: (j['playerId'] as num?)?.toInt(),
    chunks: (j['chunks'] as num?)?.toInt() ?? 0,
    createdAt: DateTime.tryParse(j['createdAt'] as String? ?? '') ?? DateTime.now(),
    authorEmail: j['authorEmail'] as String?,
    updatedAt: j['updatedAt'] == null ? null : DateTime.tryParse(j['updatedAt'] as String),
  );

  final int id;
  final String title;
  final String body;
  final int? playerId;
  final int chunks;
  final DateTime createdAt;
  final String? authorEmail;
  final DateTime? updatedAt;
}

class ReportPage {
  const ReportPage({required this.content, required this.totalItems, required this.page, required this.pageSize});

  factory ReportPage.fromJson(Json j) => ReportPage(
    content: [for (final r in j['content'] as List? ?? const []) ReportSummary.fromJson(r as Json)],
    totalItems: (j['totalItems'] as num?)?.toInt() ?? 0,
    page: (j['page'] as num?)?.toInt() ?? 0,
    pageSize: (j['pageSize'] as num?)?.toInt() ?? 20,
  );

  final List<ReportSummary> content;
  final int totalItems;
  final int page;
  final int pageSize;
}

class ReportCreated {
  const ReportCreated({required this.id, required this.title, this.playerId, required this.chunks});

  factory ReportCreated.fromJson(Json j) => ReportCreated(
    id: (j['id'] as num).toInt(),
    title: j['title'] as String,
    playerId: (j['playerId'] as num?)?.toInt(),
    chunks: (j['chunks'] as num?)?.toInt() ?? 0,
  );

  final int id;
  final String title;
  final int? playerId;
  final int chunks;
}

class CopilotSource {
  const CopilotSource({required this.rank, required this.reportId, required this.title, this.playerId, required this.score, required this.excerpt});

  factory CopilotSource.fromJson(Json j) => CopilotSource(
    rank: (j['rank'] as num?)?.toInt() ?? 0,
    reportId: (j['reportId'] as num).toInt(),
    title: j['title'] as String? ?? '',
    playerId: (j['playerId'] as num?)?.toInt(),
    score: (j['score'] as num?)?.toDouble() ?? 0,
    excerpt: j['excerpt'] as String? ?? '',
  );

  final int rank;
  final int reportId;
  final String title;
  final int? playerId;
  final double score;
  final String excerpt;
}

class CopilotAnswer {
  const CopilotAnswer({required this.answer, required this.sources});

  factory CopilotAnswer.fromJson(Json j) => CopilotAnswer(
    answer: j['answer'] as String? ?? '',
    sources: [for (final s in j['sources'] as List? ?? const []) CopilotSource.fromJson(s as Json)],
  );

  final String answer;
  final List<CopilotSource> sources;
}

const recentReportsSize = 50;

Future<ReportPage> listReports(ApiClient api, {String? q, int? playerId, int page = 0, int size = 20}) => api
    .get<Json>('/reports', query: {'page': page, 'size': size, if (q != null && q.trim().isNotEmpty) 'q': q.trim(), 'playerId': ?playerId})
    .then(ReportPage.fromJson);

Future<ReportDetail> getReport(ApiClient api, int id) => api.get<Json>('/reports/$id').then(ReportDetail.fromJson);

Future<CopilotAnswer> askCopilot(ApiClient api, {required String question, int? playerId}) =>
    api.post<Json>('/copilot/ask', {'question': question, if (playerId != null) 'playerId': playerId}).then(CopilotAnswer.fromJson);

/// The chat provider behind the Copilot: "ollama" or "groq", switchable until the backend restarts.
class CopilotProvider {
  const CopilotProvider({required this.provider, required this.groqAvailable});

  factory CopilotProvider.fromJson(Json j) => CopilotProvider(
    provider: j['provider'] as String? ?? 'ollama',
    groqAvailable: j['groqAvailable'] as bool? ?? false,
  );

  final String provider;
  final bool groqAvailable;
}

Future<CopilotProvider> getCopilotProvider(ApiClient api) =>
    api.get<Json>('/copilot/provider').then(CopilotProvider.fromJson);

Future<CopilotProvider> setCopilotProvider(ApiClient api, String provider) =>
    api.post<Json>('/copilot/provider', {'provider': provider}).then(CopilotProvider.fromJson);

Future<ReportCreated> createReport(ApiClient api, {required String title, required String body, int? playerId}) => api
    .post<Json>('/reports', {'title': title, 'body': body, 'playerId': ?playerId})
    .then(ReportCreated.fromJson);

Future<ReportCreated> updateReport(ApiClient api, int id, {required String title, required String body, int? playerId}) => api
    .put<Json>('/reports/$id', {'title': title, 'body': body, 'playerId': ?playerId})
    .then(ReportCreated.fromJson);

Future<void> deleteReport(ApiClient api, int id) => api.delete<Object?>('/reports/$id');

/// The LaTeX report of a player, as PDF bytes; null when it cannot be produced.
Future<Uint8List?> playerReportPdf(ApiClient api, int playerId) => api.privatePicture('/reports/players/$playerId/pdf');

/// "data:image/jpeg;base64,…" → bytes, for the screenshots embedded in a report body.
Uint8List? dataImageBytes(String src) {
  final comma = src.indexOf(',');
  if (!src.startsWith('data:image/') || comma < 0) return null;
  try {
    return base64Decode(src.substring(comma + 1));
  } on FormatException {
    return null;
  }
}
