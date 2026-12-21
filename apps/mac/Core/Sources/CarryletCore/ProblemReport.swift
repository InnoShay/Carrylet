import Foundation

public enum ProblemReport {
  /// The address of a new issue with the version filled in.
  public static func address(version: String) -> URL? {
    var parts = URLComponents(string: "https://github.com/InnoShay/Carrylet/issues/new")
    let body = [
      "What happened:", "", "What you expected:", "", "Surface: mac", "Version: \(version)", "",
      "Please do not paste real keys or private text.",
    ].joined(separator: "\n")
    parts?.queryItems = [
      URLQueryItem(name: "title", value: "Problem: "), URLQueryItem(name: "body", value: body),
    ]
    return parts?.url
  }
}
