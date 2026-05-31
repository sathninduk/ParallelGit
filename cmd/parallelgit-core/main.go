package main

import (
	"fmt"
	"os"

	"github.com/sathninduk/parallelgit/internal/server"
)

func main() {
	srv := server.New()
	fmt.Fprintln(os.Stderr, "parallelgit-core: server started (JSON-RPC over stdio)")
	if err := srv.Run(os.Stdin, os.Stdout); err != nil {
		fmt.Fprintln(os.Stderr, "fatal:", err)
		os.Exit(1)
	}
}
