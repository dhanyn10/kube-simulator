# 🚀 Kube Simulator

Kube Simulator is a powerful, interactive visual designer for Kubernetes infrastructure. Built with **Wails**, **Go**, and **React**, it allows developers and DevOps engineers to architect complex Kubernetes environments with a drag-and-drop interface and instantly generate valid manifests.

---

## ✨ Features

- **Visual Infrastructure Design**: Drag and drop Kubernetes resources onto a canvas to design your cluster architecture.
- **Smart Resource Configuration**: Detailed configuration panels for:
  - **Workloads**: Deployments, StatefulSets, and DaemonSets.
  - **Networking**: Services, Ingress, and Internet connectivity.
  - **Storage**: Persistent Volume Claims (PVCs) and Data Resources (ConfigMaps/Secrets).
  - **Scaling**: Horizontal Pod Autoscalers (HPA) and Vertical Pod Autoscalers (VPA).
- **Auto-Validation**: Real-time validation of names and configurations following Kubernetes DNS-1123 standards.
- **YAML Generation**: One-click generation of production-ready Kubernetes YAML manifests.
- **Simulation Engine**: Preview how traffic flows through your services and workloads.
- **Integrated Logging**: Real-time backend and frontend log monitoring with Gmail-style management.

## 🛠️ Tech Stack

- **Backend**: Go with [Wails v3](https://v3.wails.io/)
- **Frontend**: React, TypeScript, Tailwind CSS, Zustand
- **Canvas Engine**: [React Flow](https://reactflow.dev/)
- **Build System**: pnpm

## 📦 Installation

### Windows
1. Go to the [Releases](https://github.com/dhanyn10/kube-simulator/releases) page.
2. Download `Kube.Simulator-amd64-installer.exe` for a standard installation or `kube-simulator.exe` for a zero-install experience.
3. Run the application.

## 🚀 Getting Started

1. **Add Nodes**: Use the sidebar to drag resources (Pod, Service, Ingress, etc.) onto the canvas.
2. **Connect Resources**: Click and drag from one resource handle to another to define relationships.
3. **Configure**: Click on a node to open the **Right Sidebar** and customize its properties (images, replicas, ports, etc.).
4. **Simulate**: Click the **Play** button in the top menu bar to start the simulation and see connectivity in action.
5. **Export**: Once satisfied, use the **Export YAML** button to get your Kubernetes manifest.

## 🔨 Development

### Prerequisites
- [Go](https://go.dev/) 1.26+
- [Node.js](https://nodejs.org/) 22+
- [pnpm](https://pnpm.io/)
- [Wails3 CLI](https://v3.wails.io/getting-started/installation/)

### Setup
1. Clone the repository:
   ```bash
   git clone https://github.com/dhanyn10/kube-simulator.git
   cd kube-simulator
   ```

2. Install Wails3 CLI and dependencies:
   ```bash
   # Install Wails3 CLI globally
   go install github.com/wailsapp/wails/v3/cmd/wails3@latest

   # Download Go backend dependencies
   go mod download

   # Install frontend dependencies
   cd frontend
   pnpm install
   cd ..
   ```

3. Run in development mode:
   ```bash
   wails3 dev
   # or using task
   wails3 task dev
   ```

4. Build & Package for production:
   ```bash
   # Build portable binary (output: bin/kube-simulator.exe)
   wails3 task build

   # Package installer (output: build/bin/Kube Simulator-amd64-installer.exe)
   wails3 task package

   # Or using the build script
   .\build-dist.ps1
   # or ./build-dist.sh
   ```

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.

