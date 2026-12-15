// swift-tools-version: 6.0
import PackageDescription

let package = Package(
  name: "CarryletCore",
  platforms: [.macOS(.v14)],
  products: [.library(name: "CarryletCore", targets: ["CarryletCore"])],
  targets: [
    .target(name: "CarryletCore"),
    .testTarget(name: "CarryletCoreTests", dependencies: ["CarryletCore"]),
  ]
)
