package server

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"sync"
)

// JSON-RPC 2.0 request.
type Request struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      any             `json:"id"`
	Method  string          `json:"method"`
	Params  json.RawMessage `json:"params,omitempty"`
}

// JSON-RPC 2.0 response.
type Response struct {
	JSONRPC string    `json:"jsonrpc"`
	ID      any       `json:"id"`
	Result  any       `json:"result,omitempty"`
	Error   *RPCError `json:"error,omitempty"`
}

// RPCError represents a JSON-RPC 2.0 error object.
type RPCError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
	Data    any    `json:"data,omitempty"`
}

// repoState holds tracked state for an opened repository.
type repoState struct {
	ID   string `json:"id"`
	Path string `json:"path"`
}

// Server is the JSON-RPC server that reads from stdin and writes to stdout.
type Server struct {
	mu    sync.Mutex
	repos map[string]repoState
}

// New creates a new Server instance.
func New() *Server {
	return &Server{
		repos: make(map[string]repoState),
	}
}

// Run starts the JSON-RPC server loop, reading line-delimited JSON from in
// and writing responses to out. It blocks until in is closed or an I/O error occurs.
func (s *Server) Run(in io.Reader, out io.Writer) error {
	scanner := bufio.NewScanner(in)
	// Allow up to 10 MB lines.
	scanner.Buffer(make([]byte, 0, 64*1024), 10*1024*1024)

	for scanner.Scan() {
		line := scanner.Bytes()
		if len(line) == 0 {
			continue
		}

		var req Request
		if err := json.Unmarshal(line, &req); err != nil {
			resp := Response{
				JSONRPC: "2.0",
				ID:      nil,
				Error: &RPCError{
					Code:    -32700,
					Message: "Parse error",
					Data:    err.Error(),
				},
			}
			if werr := writeResponse(out, resp); werr != nil {
				return fmt.Errorf("write error: %w", werr)
			}
			continue
		}

		resp := s.dispatch(&req)
		if werr := writeResponse(out, resp); werr != nil {
			return fmt.Errorf("write error: %w", werr)
		}
	}

	if err := scanner.Err(); err != nil {
		return fmt.Errorf("scanner error: %w", err)
	}
	return nil
}

// dispatch routes a request to the appropriate handler method.
func (s *Server) dispatch(req *Request) Response {
	switch req.Method {
	case "repo.open":
		return s.handle(req, s.handleRepoOpen)
	case "branches.list":
		return s.handle(req, s.handleBranchesList)
	case "diff.compute":
		return s.handle(req, s.handleDiffCompute)
	case "drift.scan":
		return s.handle(req, s.handleDriftScan)
	case "conflict.predict":
		return s.handle(req, s.handleConflictPredict)
	case "patch.preview":
		return s.handle(req, s.handlePatchPreview)
	case "patch.apply":
		return s.handle(req, s.handlePatchApply)
	case "history.scrub":
		return s.handle(req, s.handleHistoryScrub)
	default:
		return Response{
			JSONRPC: "2.0",
			ID:      req.ID,
			Error: &RPCError{
				Code:    -32601,
				Message: "Method not found",
				Data:    fmt.Sprintf("unknown method: %s", req.Method),
			},
		}
	}
}

// handle is a helper that invokes a handler function and builds the Response.
func (s *Server) handle(req *Request, fn func(json.RawMessage) (any, *RPCError)) Response {
	result, rpcErr := fn(req.Params)
	if rpcErr != nil {
		return Response{
			JSONRPC: "2.0",
			ID:      req.ID,
			Error:   rpcErr,
		}
	}
	return Response{
		JSONRPC: "2.0",
		ID:      req.ID,
		Result:  result,
	}
}

// writeResponse marshals a Response and writes it as a single line to out.
func writeResponse(out io.Writer, resp Response) error {
	data, err := json.Marshal(resp)
	if err != nil {
		return err
	}
	data = append(data, '\n')
	_, err = out.Write(data)
	return err
}

// writeErr creates an RPCError with the given code and message.
func writeErr(code int, msg string) *RPCError {
	return &RPCError{
		Code:    code,
		Message: msg,
	}
}
